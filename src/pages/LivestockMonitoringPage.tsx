import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  DoorOpen,
  Eye,
  LogIn,
  LogOut,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useAuth } from '../lib/auth';
import { useFarmData } from '../lib/useFarmData';
import { useToast } from '../components/ui/Toast';
import { supabase } from '../lib/supabase';
import { isSupabaseAuthUserId } from '../lib/supabaseIdentity';
import { detectGateLivestock, waitForGateDetector } from '../lib/gateDetection';
import {
  cancelGateSession,
  clearGateLiveTracks,
  ensureMainGate,
  finishGateSession,
  getGateCameraMetrics,
  getGateSession,
  getGateSessionSummary,
  getActiveAnimals,
  getActiveGateSession,
  getLatestGateSession,
  listGateCameraCrossings,
  listGateAlerts,
  listGateEvents,
  recordGateCameraCrossing,
  recordGateMovement,
  setGateAlertStatus,
  startGateSession,
  syncGateLiveTracks,
  verifyGateQr,
  type GateAlert,
  type GateCameraCrossing,
  type GateCameraMetrics,
  type GateDirection,
  type GateEvent,
  type GateSession,
} from '../lib/gateMonitoring';
import { resolveFarmAnimalQr } from '../lib/gateQrVerification';
import { gateMovementDebounceKey, isGateScanDebounced, shouldPlayNewActiveAlertSound } from '../lib/gateDomain';
import { GateAnimalTracker, type GateFlow, type GateTrack } from '../lib/gateTracking';
import type { Animal } from '../types';
import './LivestockMonitoringPage.css';

const SCANNER_ID = 'livestock-gate-qr-camera';
const DEBOUNCE_MS = 20_000;
const MAX_FRAME_AGE_MS = 2_500;
const QR_CROSSING_WINDOW_MS = 20_000;

type CameraState = 'off' | 'starting' | 'scanning' | 'error';
type DetectorState = 'idle' | 'loading' | 'ready' | 'error';
type QrState = 'waiting' | 'detected' | 'verified' | 'unknown' | 'duplicate';

interface LiveFrame {
  detections: Array<{
    species: 'goat' | 'sheep';
    confidence: number;
    box: [number, number, number, number];
  }>;
  tracks: GateTrack[];
  at: number;
  message: string;
}

interface PendingQr {
  animal: Animal;
  rawValue: string;
  verificationId: string;
  trackingId: string;
  direction: GateDirection | null;
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid input syntax for type uuid/i.test(message)) {
    return 'Ang Firebase account na ito ay hindi naka-link sa Supabase Auth UUID. Gumamit ng katugmang Supabase account para sa database.';
  }
  if (/permission|denied|notallowed/i.test(message)) return 'Hindi pinayagan ang camera. I-enable ang camera permission sa browser settings.';
  if (/no camera|notfound|device/i.test(message)) return 'Walang camera na makita sa device na ito.';
  if (/relation .* does not exist|schema cache|could not find the table/i.test(message)) {
    return 'Hindi pa naidaragdag ang Smart Gate database migration sa Supabase.';
  }
  return message;
}

function animalSpecies(animal: Animal): 'goat' | 'sheep' {
  return animal.species.toLowerCase() === 'sheep' ? 'sheep' : 'goat';
}

function speciesLabel(species: string): string {
  return species.toLowerCase() === 'sheep' ? 'Tupa' : 'Kambing';
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('fil-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

function StatTile({ label, value, icon, accent, detail }: {
  label: string;
  value: number | string;
  icon: ReactNode;
  accent?: string;
  detail?: string;
}) {
  return (
    <div className="gate-stat-tile">
      <span className="gate-stat-icon" style={{ color: accent }}>{icon}</span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}

export function LivestockMonitoringPage() {
  const { user } = useAuth();
  const farmData = useFarmData();
  const toast = useToast();
  const farmAnimals = useMemo(
    () => user ? farmData.animals.filter((animal) => animal.user_id === user.id) : [],
    [farmData.animals, user],
  );
  const expectedAnimals = useMemo(() => getActiveAnimals(farmAnimals), [farmAnimals]);

  const [session, setSession] = useState<GateSession | null>(null);
  const [events, setEvents] = useState<GateEvent[]>([]);
  const [cameraCrossings, setCameraCrossings] = useState<GateCameraCrossing[]>([]);
  const [cameraMetrics, setCameraMetrics] = useState<GateCameraMetrics | null>(null);
  const [alerts, setAlerts] = useState<GateAlert[]>([]);
  const [sessionSummary, setSessionSummary] = useState<{
    expected_animal_ids: string[];
    confirmed_animal_ids: string[];
    inside_animal_ids: string[];
    unaccounted_animal_ids: string[];
  } | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [cameraState, setCameraState] = useState<CameraState>('off');
  const [cameraMessage, setCameraMessage] = useState('');
  const [detectorState, setDetectorState] = useState<DetectorState>('idle');
  const [liveFrame, setLiveFrame] = useState<LiveFrame>({
    detections: [], tracks: [], at: 0, message: 'Hihintayin ang live camera.',
  });
  const [qrState, setQrState] = useState<QrState>('waiting');
  const [qrMessage, setQrMessage] = useState('Naghihintay ng QR code.');
  const [pendingQr, setPendingQr] = useState<PendingQr | null>(null);
  const pendingQrRef = useRef<PendingQr | null>(null);
  const [gateLineY, setGateLineY] = useState(0.55);
  const [entryFlow, setEntryFlow] = useState<GateFlow>('top-to-bottom');
  const [crossingTotal, setCrossingTotal] = useState(0);
  const [windowMinutes, setWindowMinutes] = useState(60);
  const [clockNow, setClockNow] = useState(Date.now());
  const [savingEvent, setSavingEvent] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [alertBusyId, setAlertBusyId] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const sessionRef = useRef<GateSession | null>(null);
  const mountedRef = useRef(true);
  const scanLockedRef = useRef(false);
  const inferenceBusyRef = useRef(false);
  const liveSyncBusyRef = useRef(false);
  const lastLiveSyncAtRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef(new GateAnimalTracker());
  const gateLineRef = useRef(0.55);
  const entryFlowRef = useRef<GateFlow>('top-to-bottom');
  const frameRef = useRef<LiveFrame>({ detections: [], tracks: [], at: 0, message: '' });
  const recentScansRef = useRef<Map<string, number>>(new Map());
  const soundContextRef = useRef<AudioContext | null>(null);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const soundReadyRef = useRef(false);
  const qrUnlockTimerRef = useRef<number | null>(null);
  const [identifiedTrackIds, setIdentifiedTrackIds] = useState<Record<string, string>>({});

  const isMonitoring = session?.status === 'monitoring';
  const movementSets = useMemo(
    () => ({
      confirmed: new Set(sessionSummary?.confirmed_animal_ids ?? []),
      inside: new Set(sessionSummary?.inside_animal_ids ?? []),
      missing: session && session.status !== 'cancelled'
        ? sessionSummary?.unaccounted_animal_ids ?? session.expected_animal_ids
        : [],
    }),
    [session?.expected_animal_ids, sessionSummary],
  );
  const insideCount = movementSets.inside.size;
  const confirmedCount = movementSets.confirmed.size;
  const activeAlerts = useMemo(() => alerts.filter((alert) => alert.status === 'active'), [alerts]);
  const visibleTracks = useMemo(
    () => liveFrame.tracks.filter((track) => Date.now() - track.lastSeenAt <= MAX_FRAME_AGE_MS),
    [liveFrame],
  );
  const visibleGoats = visibleTracks.filter((track) => track.species === 'goat').length;
  const visibleSheep = visibleTracks.filter((track) => track.species === 'sheep').length;
  const visibleUnidentified = visibleTracks.filter((track) => !identifiedTrackIds[track.id]).length;
  const expectedForSession = useMemo(() => {
    if (session?.status !== 'monitoring') return expectedAnimals;
    const expectedIds = new Set(sessionSummary?.expected_animal_ids ?? session.expected_animal_ids);
    return getActiveAnimals(farmAnimals.filter((animal) => expectedIds.has(animal.id)));
  }, [expectedAnimals, farmAnimals, session, sessionSummary?.expected_animal_ids]);
  const expectedCount = session?.status === 'monitoring'
    ? sessionSummary?.expected_animal_ids.length ?? session.expected_count
    : expectedAnimals.length;
  const expectedGoats = expectedForSession.filter((animal) => animalSpecies(animal) === 'goat').length;
  const expectedSheep = expectedForSession.filter((animal) => animalSpecies(animal) === 'sheep').length;
  const windowSecondsLeft = session?.status === 'monitoring'
    ? Math.max(0, Math.ceil((new Date(session.started_at).getTime() + session.reconciliation_window_minutes * 60_000 - clockNow) / 1_000))
    : 0;
  const reconciliationWindowComplete = Boolean(session?.status === 'monitoring' && windowSecondsLeft === 0);
  const windowCountdown = Math.floor(windowSecondsLeft / 60) + ':' + String(windowSecondsLeft % 60).padStart(2, '0');

  const refreshSessionData = useCallback(async (sessionId: string) => {
    const [nextSession, nextEvents, nextAlerts, nextSummary, nextCrossings, nextMetrics] = await Promise.all([
      getGateSession(sessionId),
      listGateEvents(sessionId),
      listGateAlerts(sessionId),
      getGateSessionSummary(sessionId),
      listGateCameraCrossings(sessionId),
      getGateCameraMetrics(sessionId),
    ]);
    if (!mountedRef.current) return;
    sessionRef.current = nextSession;
    setSession(nextSession);
    setEvents(nextEvents);
    setCameraCrossings(nextCrossings);
    setCameraMetrics(nextMetrics);
    setCrossingTotal(nextMetrics.crossing_count);
    setAlerts(nextAlerts);
    setSessionSummary(nextSummary);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      const activeSession = sessionRef.current;
      if (activeSession?.status === 'monitoring') {
        void clearGateLiveTracks(activeSession.id).catch(() => undefined);
      }
      if (scanner) {
        void (async () => {
          try {
            if (scanner.getState() === 2 || scanner.getState() === 3) await scanner.stop();
            scanner.clear();
          } catch {
            // Camera resources are best-effort cleaned up when leaving the page.
          }
        })();
      }
      if (qrUnlockTimerRef.current !== null) window.clearTimeout(qrUnlockTimerRef.current);
      trackerRef.current.reset();
      void soundContextRef.current?.close();
    };
  }, []);

  useEffect(() => { gateLineRef.current = gateLineY; }, [gateLineY]);
  useEffect(() => { entryFlowRef.current = entryFlow; }, [entryFlow]);

  useEffect(() => { pendingQrRef.current = pendingQr; }, [pendingQr]);

  useEffect(() => {
    if (!user || farmData.loading) return;
    if (!isSupabaseAuthUserId(user.id)) {
      setPageError('Hindi naka-link ang Firebase account na ito sa Supabase Auth UUID na kailangan ng Smart Gate. Mag-sign in gamit ang katugmang Supabase account.');
      setPageLoading(false);
      return;
    }
    let cancelled = false;
    setPageLoading(true);
    setPageError('');
    void (async () => {
      try {
        const activeSession = await getActiveGateSession(user.id);
        const latest = activeSession ?? await getLatestGateSession(user.id);
        if (cancelled || !latest) return;
        const [nextEvents, nextAlerts, nextSummary, nextCrossings, nextMetrics] = await Promise.all([
          listGateEvents(latest.id),
          listGateAlerts(latest.id),
          getGateSessionSummary(latest.id),
          listGateCameraCrossings(latest.id),
          getGateCameraMetrics(latest.id),
        ]);
        if (cancelled) return;
        sessionRef.current = latest;
        setSession(latest);
        setGateLineY(Number(latest.gate_line_y ?? 0.55));
        setEntryFlow(latest.entry_flow ?? 'top-to-bottom');
        setEvents(nextEvents);
        setCameraCrossings(nextCrossings);
        setCameraMetrics(nextMetrics);
        setCrossingTotal(nextMetrics.crossing_count);
        setAlerts(nextAlerts);
        setSessionSummary(nextSummary);
        seenAlertIdsRef.current = new Set(nextAlerts.map((alert) => alert.id));
        soundReadyRef.current = true;
      } catch (error) {
        if (!cancelled) setPageError(friendlyError(error));
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [farmData.loading, user]);

  useEffect(() => {
    if (!session || !user) return;
    const channel = supabase
      .channel('gate-session-' + session.id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'gate_events',
        filter: 'session_id=eq.' + session.id,
      }, () => { void refreshSessionData(session.id); })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'gate_sessions',
        filter: 'id=eq.' + session.id,
      }, () => { void refreshSessionData(session.id); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'gate_alerts',
        filter: 'session_id=eq.' + session.id,
      }, () => { void refreshSessionData(session.id); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'gate_camera_crossings',
        filter: 'session_id=eq.' + session.id,
      }, () => { void refreshSessionData(session.id); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refreshSessionData, session?.id, user]);

  useEffect(() => {
    if (!isMonitoring) return;
    const interval = window.setInterval(() => setClockNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [isMonitoring]);

  const playAlertTone = useCallback(async () => {
    try {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) return;
      const context = soundContextRef.current ?? new AudioContextConstructor();
      soundContextRef.current = context;
      if (context.state === 'suspended') await context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 740;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.13, context.currentTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.45);
    } catch {
      // Visual alert remains available if the browser blocks audio.
    }
  }, []);

  useEffect(() => {
    if (!soundReadyRef.current || !soundEnabled) return;
    const newAlert = shouldPlayNewActiveAlertSound(soundEnabled, seenAlertIdsRef.current, alerts);
    for (const alert of alerts) seenAlertIdsRef.current.add(alert.id);
    if (newAlert) void playAlertTone();
  }, [activeAlerts, alerts, playAlertTone, soundEnabled]);

  const stopScanner = useCallback(async () => {
    const activeSession = sessionRef.current;
    const clearLiveTracks = () => {
      if (activeSession?.status === 'monitoring') {
        lastLiveSyncAtRef.current = 0;
        void clearGateLiveTracks(activeSession.id).catch(() => undefined);
      }
    };
    const scanner = scannerRef.current;
    if (!scanner) {
      clearLiveTracks();
      const stoppedFrame = { detections: [], tracks: [], at: Date.now(), message: 'Camera is off.' };
      frameRef.current = stoppedFrame;
      if (mountedRef.current) setLiveFrame(stoppedFrame);
      if (mountedRef.current) setCameraState('off');
      return;
    }
    scannerRef.current = null;
    try {
      const state = scanner.getState();
      if (state === 2 || state === 3) await scanner.stop();
      scanner.clear();
    } catch {
      // Ignore camera stop races, such as leaving the page during startup.
    }
    clearLiveTracks();
    const stoppedFrame = { detections: [], tracks: [], at: Date.now(), message: 'Camera is off.' };
    frameRef.current = stoppedFrame;
    if (mountedRef.current) setLiveFrame(stoppedFrame);
    if (mountedRef.current) setCameraState('off');
  }, []);

  const scheduleQrUnlock = useCallback((delayMs: number) => {
    if (qrUnlockTimerRef.current !== null) window.clearTimeout(qrUnlockTimerRef.current);
    qrUnlockTimerRef.current = window.setTimeout(() => {
      qrUnlockTimerRef.current = null;
      if (!mountedRef.current) return;
      scanLockedRef.current = false;
      setQrState('waiting');
      setQrMessage('Naghihintay ng susunod na QR code.');
    }, delayMs);
  }, []);

  const handleQrDecoded = useCallback(async (rawValue: string) => {
    const activeSession = sessionRef.current;
    if (scanLockedRef.current || !user || !activeSession || activeSession.status !== 'monitoring') return;
    scanLockedRef.current = true;
    setQrState('detected');
    setPendingQr(null);
    let keepLockedForConfirmation = false;
    try {
      const resolution = resolveFarmAnimalQr(rawValue, user.id, farmAnimals);
      if (resolution.status !== 'verified') {
        setQrState('unknown');
        setQrMessage(resolution.message);
        return;
      }

      const previousMovementAt = Math.max(
        recentScansRef.current.get(gateMovementDebounceKey(resolution.animal.id, 'entry')) ?? 0,
        recentScansRef.current.get(gateMovementDebounceKey(resolution.animal.id, 'exit')) ?? 0,
      );
      if (isGateScanDebounced(previousMovementAt || undefined, Date.now(), DEBOUNCE_MS)) {
        setQrState('duplicate');
        setQrMessage('Duplicate scan: kakakumpirma lang ng hayop na ito. Maghintay bago muling itala.');
        return;
      }

      const visible = frameRef.current.tracks.filter((track) => Date.now() - track.lastSeenAt <= MAX_FRAME_AGE_MS);
      if (visible.length !== 1) {
        setQrState('unknown');
        setQrMessage('Para maiugnay nang tama ang QR, isang kambing o tupa lang muna ang ilapit sa gate camera.');
        return;
      }
      const candidateTrack = visible[0];
      if (candidateTrack.species !== animalSpecies(resolution.animal)) {
        setQrState('unknown');
        setQrMessage('Hindi tugma ang QR at nakikitang uri ng hayop. Walang galaw na itatala.');
        return;
      }

      const serverVerification = await verifyGateQr(activeSession.id, rawValue);
      if (!serverVerification.verified || !serverVerification.verification_id || !serverVerification.animal_id) {
        setQrState('unknown');
        setQrMessage(serverVerification.message ?? 'Hindi na-verify ng Supabase ang QR na ito.');
        return;
      }
      const registeredAnimal = farmAnimals.find((animal) =>
        animal.id === serverVerification.animal_id && animal.user_id === user.id,
      );
      if (!registeredAnimal) {
        setQrState('unknown');
        setQrMessage('Na-verify ang QR sa server pero wala sa kasalukuyang farm list. I-refresh ang animal registry.');
        return;
      }
      setPendingQr({
        animal: registeredAnimal,
        rawValue,
        verificationId: serverVerification.verification_id,
        trackingId: candidateTrack.id,
        direction: candidateTrack.lastCrossing && Date.now() - candidateTrack.lastCrossing.at <= QR_CROSSING_WINDOW_MS
          ? candidateTrack.lastCrossing.direction
          : null,
      });
      pendingQrRef.current = {
        animal: registeredAnimal,
        rawValue,
        verificationId: serverVerification.verification_id,
        trackingId: candidateTrack.id,
        direction: candidateTrack.lastCrossing && Date.now() - candidateTrack.lastCrossing.at <= QR_CROSSING_WINDOW_MS
          ? candidateTrack.lastCrossing.direction
          : null,
      };
      setQrState('verified');
      setQrMessage(candidateTrack.lastCrossing && Date.now() - candidateTrack.lastCrossing.at <= QR_CROSSING_WINDOW_MS
        ? 'Nabasa ang QR at tumugma sa hayop na tumawid sa gate.'
        : 'Nabasa ang QR. Hintaying tumawid ang kaparehong hayop sa guhit ng gate.');
      keepLockedForConfirmation = true;
    } catch (error) {
      setQrState('unknown');
      setQrMessage(friendlyError(error));
    } finally {
      if (!keepLockedForConfirmation) scheduleQrUnlock(1_200);
    }
  }, [farmAnimals, scheduleQrUnlock, user]);

  const startScanner = useCallback(async () => {
    await stopScanner();
    if (qrUnlockTimerRef.current !== null) window.clearTimeout(qrUnlockTimerRef.current);
    qrUnlockTimerRef.current = null;
    scanLockedRef.current = false;
    setPageError('');
    setCameraMessage('');
    setCameraState('starting');
    setDetectorState('loading');
    setQrState('waiting');
    setQrMessage('Naghihintay ng QR code.');

    try {
      await waitForGateDetector();
      if (mountedRef.current) setDetectorState('ready');
    } catch (error) {
      if (mountedRef.current) {
        setDetectorState('error');
        setCameraMessage('Hindi ma-load ang goat/sheep detector: ' + friendlyError(error));
      }
    }

    if (!mountedRef.current) return;
    try {
      const scanner = new Html5Qrcode(SCANNER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: { ideal: 'environment' } },
        { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1 },
        handleQrDecoded,
        () => undefined,
      );
      if (mountedRef.current) setCameraState('scanning');
    } catch (error) {
      try { scannerRef.current?.clear(); } catch { /* startup may not have mounted the camera yet */ }
      scannerRef.current = null;
      if (mountedRef.current) {
        setCameraState('error');
        setCameraMessage(friendlyError(error));
      }
    }
  }, [handleQrDecoded, stopScanner]);

  useEffect(() => {
    if (cameraState !== 'scanning' || detectorState === 'error') return;
    let disposed = false;
    const scanFrame = async () => {
      if (disposed || inferenceBusyRef.current) return;
      const container = document.getElementById(SCANNER_ID);
      const video = container?.querySelector('video');
      if (!(video instanceof HTMLVideoElement) || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

      inferenceBusyRef.current = true;
      try {
        let canvas = canvasRef.current;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvasRef.current = canvas;
        }
        const scale = Math.min(1, 1280 / video.videoWidth, 1280 / video.videoHeight);
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context || !canvas.width || !canvas.height) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const result = await detectGateLivestock(canvas);
        if (disposed || !mountedRef.current) return;

        const detections = result.predictions.map((prediction) => ({
          species: prediction.class,
          confidence: prediction.confidence,
          box: [
            prediction.bbox.x1 / result.image.width,
            prediction.bbox.y1 / result.image.height,
            prediction.bbox.x2 / result.image.width,
            prediction.bbox.y2 / result.image.height,
          ] as [number, number, number, number],
        }));
        const at = Date.now();
        const tracking = trackerRef.current.update(detections, at, gateLineRef.current, entryFlowRef.current);
        const nextFrame: LiveFrame = {
          detections,
          tracks: tracking.tracks,
          at,
          message: detections.length === 0
            ? 'Walang kambing o tupa sa live frame.'
            : detections.length > 1
              ? detections.length + ' hayop ang nakikita; hindi iuugnay ang QR hangga’t hindi tiyak ang pagkakakilanlan.'
              : 'Nakikita ang ' + speciesLabel(detections[0].species) + ' sa camera.',
        };
        frameRef.current = nextFrame;
        setLiveFrame(nextFrame);
        if (tracking.crossings.length) {
          setCrossingTotal((count) => count + tracking.crossings.length);
          const activeSession = sessionRef.current;
          if (activeSession?.status === 'monitoring') {
            tracking.crossings.forEach((crossing) => {
              void recordGateCameraCrossing({
                sessionId: activeSession.id,
                crossingKey: crypto.randomUUID(),
                trackingId: crossing.trackingId,
                species: crossing.species,
                direction: crossing.direction,
                confidence: crossing.confidence,
                movementObservation: crossing.observation,
              }).then(async () => {
                try {
                  const metrics = await getGateCameraMetrics(activeSession.id);
                  if (!mountedRef.current) return;
                  setCameraMetrics(metrics);
                  setCrossingTotal(metrics.crossing_count);
                } catch {
                  // The crossing save succeeded; realtime refresh can update its metrics later.
                }
              }).catch(() => {
                if (mountedRef.current) {
                  setCameraMessage('Nakita ang pagtawid, pero hindi ito na-save sa history. Ituloy ang QR verification at subukan muli ang koneksyon.');
                }
              });
            });
          }
        }
        const activeSession = sessionRef.current;
        if (
          activeSession?.status === 'monitoring' &&
          !liveSyncBusyRef.current &&
          at - lastLiveSyncAtRef.current >= 5_000
        ) {
          liveSyncBusyRef.current = true;
          lastLiveSyncAtRef.current = at;
          void syncGateLiveTracks(activeSession.id, tracking.tracks.map((track) => ({
            trackingId: track.id,
            species: track.species,
            confidence: track.confidence,
          }))).catch(() => {
            if (mountedRef.current) setCameraMessage('Tuloy ang live camera, pero hindi ma-update ang kasalukuyang bilang sa dashboard.');
          }).finally(() => {
            liveSyncBusyRef.current = false;
          });
        }
        const pending = pendingQrRef.current;
        const linkedCrossing = pending && !pending.direction
          ? tracking.crossings.find((crossing) => crossing.trackingId === pending.trackingId && crossing.species === animalSpecies(pending.animal))
          : undefined;
        if (pending && linkedCrossing) {
          const updatedPending = { ...pending, direction: linkedCrossing.direction };
          pendingQrRef.current = updatedPending;
          setPendingQr(updatedPending);
          setQrMessage('Nabasa ang QR at tumawid ang kaparehong hayop sa gate. Kumpirmahin ang galaw.');
        }
        setDetectorState('ready');
      } catch (error) {
        if (!disposed && mountedRef.current) {
          setDetectorState('error');
          trackerRef.current.reset();
          const unavailableFrame = { detections: [], tracks: [], at: Date.now(), message: friendlyError(error) };
          frameRef.current = unavailableFrame;
          setLiveFrame(unavailableFrame);
        }
      } finally {
        inferenceBusyRef.current = false;
      }
    };
    void scanFrame();
    const interval = window.setInterval(() => { void scanFrame(); }, 1_000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      inferenceBusyRef.current = false;
    };
  }, [cameraState, detectorState]);

  useEffect(() => {
    if (!isMonitoring || !reconciliationWindowComplete || cameraState !== 'scanning') return;
    void stopScanner().then(() => {
      setPendingQr(null);
      pendingQrRef.current = null;
      scanLockedRef.current = false;
      setCameraMessage('Nagtapos na ang reconciliation window. Tapusin ang session para makita ang mga hayop na kailangan ng verification.');
      setQrMessage('Tapos na ang reconciliation window.');
    });
  }, [cameraState, isMonitoring, reconciliationWindowComplete, stopScanner]);

  const startSession = useCallback(async () => {
    if (!user) return;
    if (!isSupabaseAuthUserId(user.id)) {
      setPageError('Hindi naka-link ang account na ito sa Supabase Auth UUID. Hindi ligtas magsimula ng gate session.');
      return;
    }
    if (expectedAnimals.length === 0) {
      setPageError('Walang active goat o sheep na maidaragdag. I-check muna ang Animal Registry.');
      return;
    }
    setPageLoading(true);
    setPageError('');
    try {
      const gate = await ensureMainGate(user.id);
      const created = await startGateSession(
        gate.id,
        expectedAnimals.map((animal) => animal.id),
        windowMinutes,
        gateLineY,
        entryFlow,
      );
      sessionRef.current = created;
      setSession(created);
      setEvents([]);
      setCameraCrossings([]);
      setCameraMetrics(null);
      setAlerts([]);
      setSessionSummary(null);
      trackerRef.current.reset();
      frameRef.current = { detections: [], tracks: [], at: 0, message: 'Inihahanda ang camera.' };
      setLiveFrame(frameRef.current);
      setCrossingTotal(0);
      lastLiveSyncAtRef.current = 0;
      setIdentifiedTrackIds({});
      setPendingQr(null);
      pendingQrRef.current = null;
      seenAlertIdsRef.current.clear();
      soundReadyRef.current = true;
      await startScanner();
      await refreshSessionData(created.id);
      toast('Nagsimula ang Smart Gate session.', 'success');
    } catch (error) {
      setPageError(friendlyError(error));
    } finally {
      setPageLoading(false);
    }
  }, [entryFlow, expectedAnimals, gateLineY, refreshSessionData, startScanner, toast, user, windowMinutes]);

  const confirmMovement = useCallback(async () => {
    if (!pendingQr || !session || !user || savingEvent) return;
    const current = frameRef.current;
    const currentTracks = current.tracks.filter((track) => Date.now() - track.lastSeenAt <= MAX_FRAME_AGE_MS);
    const track = currentTracks.find((candidate) => candidate.id === pendingQr.trackingId);
    if (
      Date.now() - current.at > MAX_FRAME_AGE_MS ||
      currentTracks.length !== 1 ||
      !track ||
      track.consecutiveHits < 2 ||
      track.confidence < 0.4 ||
      track.species !== animalSpecies(pendingQr.animal) ||
      !pendingQr.direction ||
      !track.lastCrossing ||
      track.lastCrossing.direction !== pendingQr.direction ||
      Date.now() - track.lastCrossing.at > QR_CROSSING_WINDOW_MS
    ) {
      setQrMessage('Hindi pa ligtas itala. Panatilihin sa camera ang iisang hayop at hintaying tumawid ito sa guhit ng gate.');
      return;
    }

    const direction = pendingQr.direction;

    setSavingEvent(true);
    try {
      const result = await recordGateMovement({
        sessionId: session.id,
        verificationId: pendingQr.verificationId,
        direction,
        species: track.species,
        confidence: track.confidence,
        trackingId: track.id,
        movementObservation: track.lastCrossing.observation,
      });
      if (result.duplicate) {
        setQrState('duplicate');
        setQrMessage('Duplicate scan: naitala na ang parehong direksyon sa loob ng 20 segundo.');
      } else {
        setQrState('verified');
        setQrMessage(pendingQr.animal.tag_id + ' — ' + pendingQr.animal.name + ' ay ' + (direction === 'entry' ? 'nakabalik' : 'lumabas') + '.');
        toast('Movement recorded: ' + pendingQr.animal.tag_id, 'success');
      }
      recentScansRef.current.set(gateMovementDebounceKey(pendingQr.animal.id, direction), Date.now());
      setIdentifiedTrackIds((currentIds) => ({ ...currentIds, [track.id]: pendingQr.animal.id }));
      setPendingQr(null);
      pendingQrRef.current = null;
      scanLockedRef.current = true;
      await refreshSessionData(session.id);
      scheduleQrUnlock(1_400);
    } catch (error) {
      setQrState('unknown');
      setQrMessage(friendlyError(error));
      setPendingQr(null);
      pendingQrRef.current = null;
      scanLockedRef.current = true;
      scheduleQrUnlock(1_400);
    } finally {
      setSavingEvent(false);
    }
  }, [pendingQr, refreshSessionData, savingEvent, scheduleQrUnlock, session, toast, user]);

  const dismissQr = useCallback(() => {
    if (qrUnlockTimerRef.current !== null) window.clearTimeout(qrUnlockTimerRef.current);
    qrUnlockTimerRef.current = null;
    setPendingQr(null);
    pendingQrRef.current = null;
    scanLockedRef.current = false;
    setQrState('waiting');
    setQrMessage('Naghihintay ng QR code.');
  }, []);

  const onFinishSession = useCallback(async () => {
    if (!session) return;
    setFinishing(true);
    setPageError('');
    try {
      await stopScanner();
      const result = await finishGateSession(session.id);
      setPendingQr(null);
      pendingQrRef.current = null;
      scanLockedRef.current = false;
      const finishedSession = session ? {
        ...session,
        status: 'reconciled' as const,
        ended_at: new Date().toISOString(),
        entered_count: result.entered_count,
        exited_count: result.exited_count,
        missing_count: result.unaccounted_count,
      } : null;
      sessionRef.current = finishedSession;
      setSession(finishedSession);
      await refreshSessionData(session.id);
      setConfirmFinish(false);
      setQrState('waiting');
      setQrMessage('Tapos na ang reconciliation window.');
      toast(
        result.unaccounted_count
          ? result.unaccounted_count + ' hayop ang nangangailangan ng verification.'
          : 'Lahat ng expected na hayop ay na-verify.',
        result.unaccounted_count ? 'warning' : 'success',
      );
    } catch (error) {
      setPageError(friendlyError(error));
    } finally {
      setFinishing(false);
    }
  }, [refreshSessionData, session, stopScanner, toast]);

  const onCancelSession = useCallback(async () => {
    if (!session) return;
    setFinishing(true);
    try {
      await stopScanner();
      await cancelGateSession(session.id);
      setPendingQr(null);
      pendingQrRef.current = null;
      scanLockedRef.current = false;
      const cancelledSession = { ...session, status: 'cancelled' as const, ended_at: new Date().toISOString() };
      sessionRef.current = cancelledSession;
      setSession(cancelledSession);
      setConfirmCancel(false);
      setPendingQr(null);
      setQrState('waiting');
      setQrMessage('Kinansela ang monitoring session. Napanatili ang movement history.');
    } catch (error) {
      setPageError(friendlyError(error));
    } finally {
      setFinishing(false);
    }
  }, [session, stopScanner]);

  const updateAlert = useCallback(async (alert: GateAlert, status: 'acknowledged' | 'resolved') => {
    setAlertBusyId(alert.id);
    try {
      await setGateAlertStatus(alert.id, status);
      if (session) await refreshSessionData(session.id);
      toast(status === 'resolved' ? 'Nalutas ang alert.' : 'Na-acknowledge ang alert.', 'success');
    } catch (error) {
      setPageError(friendlyError(error));
    } finally {
      setAlertBusyId(null);
    }
  }, [refreshSessionData, session, toast]);

  const toggleSound = useCallback(async () => {
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    if (enabled) {
      try {
        const AudioContextConstructor = window.AudioContext;
        if (!AudioContextConstructor) return;
        const context = soundContextRef.current ?? new AudioContextConstructor();
        soundContextRef.current = context;
        if (context.state === 'suspended') await context.resume();
      } catch {
        setSoundEnabled(false);
        setPageError('Hindi available ang audio sa browser na ito.');
      }
    }
  }, [soundEnabled]);

  const runSoundTest = useCallback(() => {
    setSoundEnabled(true);
    void playAlertTone();
  }, [playAlertTone]);

  const accountAnimal = (id: string) => farmAnimals.find((animal) => animal.id === id);
  const qrMatchingDetector = Boolean(pendingQr && pendingQr.direction && (() => {
    const visible = liveFrame.tracks.filter((track) => Date.now() - track.lastSeenAt <= MAX_FRAME_AGE_MS);
    const track = visible.find((candidate) => candidate.id === pendingQr.trackingId);
    return Date.now() - liveFrame.at <= MAX_FRAME_AGE_MS && visible.length === 1 && track &&
      track.consecutiveHits >= 2 && track.confidence >= 0.4 &&
      track.species === animalSpecies(pendingQr.animal) && track.lastCrossing?.direction === pendingQr.direction &&
      Date.now() - track.lastCrossing.at <= QR_CROSSING_WINDOW_MS;
  })());
  const directionCounts = {
    entry: events.filter((event) => event.direction === 'entry').length,
    exit: events.filter((event) => event.direction === 'exit').length,
  };

  return (
    <main className="livestock-gate-page">
      <div className="gate-page-heading">
        <div>
          <div className="gate-eyebrow"><Activity size={15} /> PAGMAMANTYAG SA CAMERA</div>
          <h1>Camera Monitoring</h1>
          <p>Binibilang ang nakikitang kambing at tupa. QR ang nagkukumpirma kung sino ang tumawid.</p>
        </div>
        <div className={'gate-session-pill ' + (isMonitoring ? 'is-live' : '')}>
          <span className="gate-session-dot" />
          {pageLoading ? 'Inihahanda' : isMonitoring ? 'Nagmo-monitor' : session?.status === 'reconciled' ? 'Tapos na ang pagsusuri' : 'Hindi pa nagsisimula'}
        </div>
      </div>

      {pageError && (
        <div className="gate-inline-error" role="alert">
          <AlertTriangle size={18} />
          <span>{pageError}</span>
          <button type="button" onClick={() => setPageError('')} aria-label="Isara ang error"><X size={16} /></button>
        </div>
      )}

      {pageLoading && !session && (
        <Card className="gate-loading-card">
          <RefreshCw size={18} className="gate-spin" /> Inihahanda ang livestock gate data…
        </Card>
      )}

      <div className="gate-stats-grid">
        <StatTile label="Inaasahan" value={expectedCount} detail={`${expectedGoats} kambing · ${expectedSheep} tupa`} icon={<ShieldCheck size={21} />} accent="#238B45" />
        <StatTile label="Nakikita ngayon" value={visibleTracks.length} detail={`${visibleGoats} kambing · ${visibleSheep} tupa`} icon={<Eye size={21} />} accent="#2563EB" />
        <StatTile label="Tawid sa camera" value={cameraMetrics?.crossing_count ?? crossingTotal} detail={session ? `${session.max_visible_tracks} ang pinakamaraming sabay-sabay na nakita` : undefined} icon={<Activity size={21} />} accent="#0F766E" />
        <StatTile label="Nakilala sa QR" value={confirmedCount} icon={<QrCode size={21} />} accent="#2563EB" />
        <StatTile label="Nakumpirmang pasok" value={cameraMetrics?.verified_entry_count ?? (isMonitoring ? directionCounts.entry : session?.entered_count ?? directionCounts.entry)} icon={<LogIn size={21} />} accent="#238B45" />
        <StatTile label="Nakumpirmang labas" value={cameraMetrics?.verified_exit_count ?? (isMonitoring ? directionCounts.exit : session?.exited_count ?? directionCounts.exit)} icon={<LogOut size={21} />} accent="#D97706" />
        <StatTile label="Nasa kulungan" value={insideCount} icon={<DoorOpen size={21} />} accent="#0F766E" />
        <StatTile label="Hindi pa nakikilala" value={visibleUnidentified} icon={<AlertTriangle size={21} />} accent={visibleUnidentified ? '#D97706' : '#6B7280'} />
      </div>

      <div className="gate-main-grid">
        <Card className="gate-camera-card" padding="md">
          <div className="gate-card-heading">
            <div className="gate-heading-icon"><Camera size={19} /></div>
            <div>
              <h2>Camera sa Gate</h2>
              <p>Main Gate · QR lang kapag malinaw ang isang hayop</p>
            </div>
            <span className={'gate-status-badge ' + (cameraState === 'scanning' ? 'is-good' : cameraState === 'error' ? 'is-bad' : '')}>
              <span className="gate-status-dot" />
              {cameraState === 'scanning' ? 'Bukas ang camera' : cameraState === 'starting' ? 'Binubuksan' : cameraState === 'error' ? 'Hindi magamit' : 'Nakasara'}
            </span>
          </div>

          <div className="gate-video-frame">
            <div id={SCANNER_ID} className={cameraState === 'off' || cameraState === 'error' ? 'gate-video-hidden' : 'gate-video-mounted'} />
            {cameraState !== 'scanning' && cameraState !== 'starting' && (
              <div className="gate-camera-placeholder">
                {cameraState === 'error' ? <CameraOff size={36} /> : <Camera size={36} />}
                <strong>{cameraState === 'error' ? 'Hindi makakonekta sa camera' : 'Kailangan ng aktuwal na gate camera'}</strong>
                <span>{cameraMessage || 'Walang ipinapakitang video o AI result hangga’t walang camera.'}</span>
              </div>
            )}
            {cameraState === 'scanning' && (
              <>
                <div className="gate-entry-line" style={{ top: `${gateLineY * 100}%` }}>
                  <span>{entryFlow === 'top-to-bottom' ? 'PASOK ↓' : 'PASOK ↑'}</span>
                </div>
                {visibleTracks.map((track) => {
                  const identity = farmAnimals.find((animal) => animal.id === identifiedTrackIds[track.id]);
                  const movement = track.movement === 'stopped' ? 'Huminto · pakitingnan' : track.movement === 'slow' ? 'Mabagal ang galaw' : 'Normal na galaw';
                  return (
                    <div
                      className={'gate-track-box ' + (track.observation !== 'normal' ? 'has-observation' : '')}
                      key={track.id}
                      style={{ left: `${track.box[0] * 100}%`, top: `${track.box[1] * 100}%`, width: `${(track.box[2] - track.box[0]) * 100}%`, height: `${(track.box[3] - track.box[1]) * 100}%` }}
                    >
                      <strong>{identity ? `${identity.tag_id} · ${identity.name}` : speciesLabel(track.species)}</strong>
                      <span>{movement}</span>
                    </div>
                  );
                })}
                <div className="gate-camera-overlay">
                  <span><span className="gate-live-dot" /> LIVE</span>
                  <span>{visibleTracks.length} hayop na nakikita</span>
                </div>
              </>
            )}
          </div>

          <div className="gate-camera-status-row">
            <span className={'gate-status-line ' + (detectorState === 'ready' ? 'good' : detectorState === 'error' ? 'bad' : '')}>
              <Activity size={15} /> {detectorState === 'ready' ? 'Sinusuri ang mga hayop' : detectorState === 'loading' ? 'Inihahanda ang camera' : detectorState === 'error' ? 'Pansamantalang hindi masuri' : 'Handa kapag nagsimula'}
            </span>
            <span className={'gate-status-line ' + (qrState === 'verified' ? 'good' : qrState === 'unknown' ? 'bad' : '')}>
              <QrCode size={15} /> Pagkilala sa eartag: {qrState === 'waiting' ? 'Naghihintay' : qrState === 'detected' ? 'Nabasa' : qrState === 'verified' ? 'Nakilala' : qrState === 'unknown' ? 'Hindi nakilala' : 'Naulit'}
            </span>
            <span className="gate-status-line"><Clock3 size={15} /> {liveFrame.message}</span>
          </div>

          <div className="gate-qr-result" aria-live="polite">
            <div className={'gate-qr-icon ' + (qrState === 'unknown' ? 'is-error' : qrState === 'verified' ? 'is-verified' : '')}>
              {qrState === 'unknown' ? <AlertTriangle size={19} /> : qrState === 'verified' ? <CheckCircle2 size={19} /> : <QrCode size={19} />}
            </div>
            {pendingQr?.animal.photo_url && (
              <img className="gate-qr-animal-photo" src={pendingQr.animal.photo_url} alt={pendingQr.animal.name} />
            )}
            <div className="gate-qr-copy">
              <strong>{pendingQr ? pendingQr.animal.name + ' · ' + pendingQr.animal.tag_id : qrMessage}</strong>
          <span>{pendingQr ? speciesLabel(pendingQr.animal.species) + (pendingQr.animal.breed ? ' · ' + pendingQr.animal.breed : '') : qrState === 'unknown' ? 'Hindi itatala ang scan na ito.' : 'Susuriin ang QR sa talaan ng mga hayop sa bukid na ito.'}</span>
            </div>
            {pendingQr && qrState !== 'duplicate' && <Button size="sm" onClick={confirmMovement} loading={savingEvent} disabled={!qrMatchingDetector} leftIcon={<Check size={15} />}>{pendingQr.direction === 'entry' ? 'Kumpirmahin ang pagbalik' : pendingQr.direction === 'exit' ? 'Kumpirmahin ang paglabas' : 'Hintayin ang pagtawid'}</Button>}
            {(qrState === 'unknown' || qrState === 'duplicate' || pendingQr) && <Button variant="ghost" size="sm" onClick={dismissQr} leftIcon={<X size={15} />}>Dismiss</Button>}
          </div>

          <div className="gate-gate-config">
            <div>
              <strong>Guhit at direksyon ng gate</strong>
              <span>Itakda ang guhit sa video; ang pagtawid nito ang magpapasya sa pasok o labas.</span>
            </div>
            <input aria-label="Puwesto ng guhit ng gate" type="range" min="25" max="75" step="1" value={Math.round(gateLineY * 100)} onChange={(event) => setGateLineY(Number(event.target.value) / 100)} disabled={isMonitoring || savingEvent} />
            <div className="gate-direction-switch" role="group" aria-label="Gate direction">
              <button type="button" className={entryFlow === 'top-to-bottom' ? 'selected' : ''} onClick={() => setEntryFlow('top-to-bottom')} disabled={isMonitoring || savingEvent}>
                <LogIn size={16} /> Pasok ↓
              </button>
              <button type="button" className={entryFlow === 'bottom-to-top' ? 'selected' : ''} onClick={() => setEntryFlow('bottom-to-top')} disabled={isMonitoring || savingEvent}>
                <LogIn size={16} /> Pasok ↑
              </button>
            </div>
          </div>

          <div className="gate-camera-actions">
            {!isMonitoring ? (
              <Button size="lg" fullWidth onClick={startSession} loading={pageLoading || farmData.loading} disabled={!isSupabaseAuthUserId(user?.id)} leftIcon={<Play size={17} />}>
                Simulan ang monitoring
              </Button>
            ) : cameraState === 'scanning' ? (
              <Button variant="secondary" size="lg" fullWidth onClick={() => { void stopScanner(); setPendingQr(null); scanLockedRef.current = false; }} leftIcon={<Pause size={17} />}>
                I-pause ang camera
              </Button>
            ) : (
              <Button size="lg" fullWidth onClick={startScanner} loading={cameraState === 'starting'} leftIcon={<Play size={17} />}>
                Ibalik ang camera
              </Button>
            )}
            {cameraState === 'error' && isMonitoring && <Button variant="outline" onClick={startScanner} leftIcon={<RefreshCw size={16} />}>Subukan muli</Button>}
          </div>

          {cameraState === 'scanning' && (
            <p className="gate-model-note">Nakikita ng camera ang uri at galaw. Ang QR lang ang nag-uugnay ng nakitang hayop sa eksaktong profile; kailangang iisa lang ang hayop sa frame para maiwasan ang maling pagkilala.</p>
          )}
        </Card>

        <div className="gate-side-column">
          <Card className="gate-session-card">
            <div className="gate-card-heading">
              <div className="gate-heading-icon"><ShieldCheck size={19} /></div>
              <div><h2>Session at paghahambing</h2><p>Ang aktibong kawan sa simula ang gagamiting batayan.</p></div>
            </div>
            <div className="gate-session-facts">
              <div><span>Gate</span><strong>Main Gate</strong></div>
              <div><span>Aktibong kawan sa simula</span><strong>{session?.expected_count ?? expectedAnimals.length} hayop</strong></div>
              {session && <div><span>Pinakamaraming sabay na nakita</span><strong>{session.max_visible_tracks}</strong></div>}
              {session && <div><span>Nagsimula</span><strong>{new Date(session.started_at).toLocaleString('fil-PH')}</strong></div>}
              {isMonitoring && <div><span>Natitirang oras</span><strong>{reconciliationWindowComplete ? 'Handa nang ihambing' : windowCountdown}</strong></div>}
              <div><span>Oras ng paghahambing</span>
                {session
                  ? <strong>{session.reconciliation_window_minutes} minuto</strong>
                  : <select value={windowMinutes} onChange={(event) => setWindowMinutes(Number(event.target.value))} aria-label="Oras ng paghahambing">
                      <option value={15}>15 minuto</option><option value={30}>30 minuto</option>
                      <option value={60}>1 oras</option><option value={120}>2 oras</option>
                    </select>}
              </div>
            </div>
            {isMonitoring && (
              <div className="gate-reconcile-box">
                <p>{reconciliationWindowComplete ? 'Tapos na ang itinakdang oras. Ihahambing ngayon ang mga na-verify na QR sa inaasahang kawan.' : 'Hintayin ang itinakdang oras (' + windowCountdown + ' ang natitira). Hindi mamarkahang hindi nakita ang hayop mula sa isang frame lang.'}</p>
                {!confirmFinish ? (
                  <Button variant="outline" fullWidth disabled={!reconciliationWindowComplete} onClick={() => setConfirmFinish(true)} leftIcon={<CheckCircle2 size={16} />}>Tapusin ang paghahambing</Button>
                ) : (
                  <div className="gate-confirm-box">
                    <strong>Kumpirmahin ang pagtatapos?</strong>
                    <span>Ang hindi na-scan ay lalagyan lang ng “Kailangang beripikahin,” hindi permanenteng nawawala.</span>
                    <div><Button size="sm" onClick={onFinishSession} loading={finishing}>Kumpirmahin</Button><Button size="sm" variant="ghost" onClick={() => setConfirmFinish(false)}>Bumalik</Button></div>
                  </div>
                )}
                {!confirmCancel ? (
                  <button className="gate-cancel-link" type="button" onClick={() => setConfirmCancel(true)}>Kanselahin ang session</button>
                ) : (
                  <div className="gate-confirm-box is-cancel">
                    <strong>Kanselahin ang session?</strong><span>Mananatili ang mga movement log.</span>
                    <div><Button size="sm" variant="danger" onClick={onCancelSession} loading={finishing}>Kanselahin</Button><Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>Bumalik</Button></div>
                  </div>
                )}
              </div>
            )}
            {session?.status === 'reconciled' && (
              <div className={'gate-finish-summary ' + (session.missing_count ? 'has-missing' : '')}>
                <CheckCircle2 size={18} />
                <span>{session.missing_count ? session.missing_count + ' hayop ang kailangang beripikahin.' : 'Na-verify ang lahat ng inaasahang hayop.'}</span>
              </div>
            )}
            {session && session.status !== 'monitoring' && (
              <Button fullWidth onClick={startSession} loading={pageLoading || farmData.loading} leftIcon={<Play size={16} />}>
                Simulan muli
              </Button>
            )}
          </Card>

          <Card className="gate-sound-card">
            <div className="gate-card-heading">
              <div className="gate-heading-icon"><Bell size={18} /></div>
              <div><h2>Tunog ng alerto</h2><p>Isang maikling tunog para sa bagong alerto.</p></div>
            </div>
            <div className="gate-sound-actions">
              <Button variant={soundEnabled ? 'success' : 'secondary'} size="sm" onClick={() => { void toggleSound(); }} leftIcon={soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}>
                {soundEnabled ? 'May tunog' : 'Naka-mute'}
              </Button>
              <Button variant="ghost" size="sm" onClick={runSoundTest} leftIcon={<Volume2 size={16} />}>Subukan ang tunog</Button>
            </div>
          </Card>
        </div>
      </div>

      <div className="gate-lower-grid">
        <Card className="gate-movement-card">
          <div className="gate-card-heading">
            <div className="gate-heading-icon"><Activity size={18} /></div>
            <div><h2>Mga naitalang galaw</h2><p>Nase-save kapag nabasa ang rehistradong QR at tumawid ang kaparehong hayop sa guhit.</p></div>
            {session && <span className="gate-count-pill">{events.length}</span>}
          </div>
          {events.length === 0 && cameraCrossings.length === 0 ? (
            <div className="gate-empty-state"><QrCode size={23} /><span>Wala pang confirmed movement sa session na ito.</span></div>
          ) : (
            <>
              {events.length === 0
                ? <div className="gate-empty-state"><QrCode size={23} /><span>Wala pang nakilalang hayop sa session na ito.</span></div>
                : <div className="gate-events-list">
                    {events.slice(0, 12).map((event) => {
                      const animal = accountAnimal(event.animal_id);
                      return (
                        <div className="gate-event-row" key={event.id}>
                          <span className={'gate-direction-icon ' + event.direction}>
                            {event.direction === 'entry' ? <LogIn size={16} /> : <LogOut size={16} />}
                          </span>
                          <div className="gate-event-animal">
                          <strong>{animal?.name ?? 'Rehistradong hayop'}</strong>
                            <span>{animal?.tag_id ?? event.animal_id.slice(0, 8)} · {speciesLabel(event.species_detected)} · {event.direction === 'entry' ? 'Pumasok' : 'Lumabas'}</span>
                          </div>
                          <span className="gate-event-time">{formatTime(event.created_at)}</span>
                          <ChevronRight size={15} className="gate-event-chevron" />
                        </div>
                      );
                    })}
                  </div>}
              {cameraCrossings.length > 0 && (
                <div className="gate-events-list" style={{ marginTop: events.length ? 14 : 0 }}>
                  <div className="gate-card-heading" style={{ padding: '4px 0 8px' }}>
                    <div><h3>Mga tawid na nakita ng camera</h3><p>Hindi pa nakikilala ang hayop hangga’t walang na-verify na QR.</p></div>
                    <span className="gate-count-pill">{cameraMetrics?.crossing_count ?? cameraCrossings.length}</span>
                  </div>
                  {cameraCrossings.slice(0, 12).map((crossing) => {
                    const animal = crossing.animal_id ? accountAnimal(crossing.animal_id) : undefined;
                    return (
                      <div className="gate-event-row" key={crossing.id}>
                        <span className={'gate-direction-icon ' + crossing.direction}>
                          {crossing.direction === 'entry' ? <LogIn size={16} /> : <LogOut size={16} />}
                        </span>
                        <div className="gate-event-animal">
                          <strong>{animal ? `${animal.tag_id} · ${animal.name}` : 'Hindi pa nakikilala'}</strong>
                          <span>{speciesLabel(crossing.species_detected)} · {crossing.direction === 'entry' ? 'Tumawid papasok' : 'Tumawid palabas'} · {crossing.qr_verified ? 'Na-verify ang QR' : 'Wala pang beripikasyon ng QR'}</span>
                        </div>
                        <span className="gate-event-time">{formatTime(crossing.created_at)}</span>
                        <ChevronRight size={15} className="gate-event-chevron" />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </Card>

        <Card className={'gate-alerts-card ' + (activeAlerts.length ? 'has-active-alerts' : '')}>
          <div className="gate-card-heading">
            <div className={'gate-heading-icon ' + (activeAlerts.length ? 'alert-icon' : '')}><AlertTriangle size={18} /></div>
            <div><h2>Mga hayop na hindi pa nakukumpirma</h2><p>Kailangang beripikahin muna; hindi ito permanenteng nawawala.</p></div>
            {activeAlerts.length > 0 && <span className="gate-alert-count">{activeAlerts.length}</span>}
          </div>
          {alerts.length === 0 ? (
            <div className="gate-empty-state"><ShieldCheck size={23} /><span>{session?.status === 'reconciled' ? 'Walang hayop na kailangang beripikahin sa session na ito.' : 'Wala pang aktibong alerto. Tapusin ang paghahambing para suriin ang kawan.'}</span></div>
          ) : (
            <div className="gate-alert-list">
              {alerts.map((alert) => {
                const animal = accountAnimal(alert.animal_id);
                return (
                  <div className={'gate-alert-row status-' + alert.status} key={alert.id}>
                    {animal?.photo_url
                      ? <img className="gate-alert-photo" src={animal.photo_url} alt="" />
                      : <span className="gate-alert-photo-placeholder">{speciesLabel(animal?.species ?? 'goat').slice(0, 1)}</span>}
                    <div className="gate-alert-copy">
                      <strong>{animal?.tag_id ?? animal?.name ?? alert.animal_id.slice(0, 8)} <span>· {speciesLabel(animal?.species ?? 'goat')}</span></strong>
                      <span>{animal?.name ?? alert.message}</span>
                      <small>{alert.status === 'active' ? 'Aktibo · kailangang beripikahin' : alert.status === 'acknowledged' ? 'Nakita na' : 'Nalutas na'}</small>
                    </div>
                    {alert.status !== 'resolved' && (
                      <div className="gate-alert-actions">
                        {alert.status === 'active' && <button type="button" disabled={alertBusyId === alert.id} onClick={() => { void updateAlert(alert, 'acknowledged'); }}>Nakita ko</button>}
                        {alert.alert_type === 'unaccounted' && !isMonitoring && <button type="button" disabled={pageLoading || farmData.loading} onClick={() => { void startSession(); }}>I-Rescan</button>}
                        <button type="button" className="resolve" disabled={alertBusyId === alert.id} onClick={() => { void updateAlert(alert, 'resolved'); }}>Isara</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="gate-operation-note">
        <ShieldCheck size={16} />
        <span>Ang QR ang nagkukumpirma ng eksaktong hayop; ang camera ay kumikilala lamang ng kambing o tupa. Iisang direksyon ang daanan at isang hayop muna bawat scan. Hindi ito diagnosis o permanenteng ulat ng nawawalang hayop.</span>
      </div>
    </main>
  );
}
