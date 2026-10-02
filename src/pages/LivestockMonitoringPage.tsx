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
import { detectLocalLivestock, preloadLocalSpeciesDetector } from '../lib/localSpeciesDetector';
import {
  cancelGateSession,
  ensureMainGate,
  finishGateSession,
  getActiveAnimals,
  getActiveGateSession,
  getGateAnimalSets,
  getLatestGateSession,
  listGateAlerts,
  listGateEvents,
  recordGateMovement,
  setGateAlertStatus,
  startGateSession,
  verifyGateQr,
  type GateAlert,
  type GateDirection,
  type GateEvent,
  type GateSession,
} from '../lib/gateMonitoring';
import { resolveFarmAnimalQr } from '../lib/gateQrVerification';
import type { Animal } from '../types';
import './LivestockMonitoringPage.css';

const SCANNER_ID = 'livestock-gate-qr-camera';
const DEBOUNCE_MS = 20_000;
const MAX_FRAME_AGE_MS = 2_500;

type CameraState = 'off' | 'starting' | 'scanning' | 'error';
type DetectorState = 'idle' | 'loading' | 'ready' | 'error';
type QrState = 'waiting' | 'detected' | 'verified' | 'unknown' | 'duplicate';

interface LiveFrame {
  detections: Array<{ species: 'goat' | 'sheep'; confidence: number }>;
  at: number;
  stableFrames: number;
  message: string;
}

interface PendingQr {
  animal: Animal;
  rawValue: string;
  verificationId: string;
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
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

function StatTile({ label, value, icon, accent }: {
  label: string;
  value: number | string;
  icon: ReactNode;
  accent?: string;
}) {
  return (
    <div className="gate-stat-tile">
      <span className="gate-stat-icon" style={{ color: accent }}>{icon}</span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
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
  const [alerts, setAlerts] = useState<GateAlert[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [cameraState, setCameraState] = useState<CameraState>('off');
  const [cameraMessage, setCameraMessage] = useState('');
  const [detectorState, setDetectorState] = useState<DetectorState>('idle');
  const [liveFrame, setLiveFrame] = useState<LiveFrame>({
    detections: [], at: 0, stableFrames: 0, message: 'Hihintayin ang live camera.',
  });
  const [qrState, setQrState] = useState<QrState>('waiting');
  const [qrMessage, setQrMessage] = useState('Naghihintay ng QR code.');
  const [pendingQr, setPendingQr] = useState<PendingQr | null>(null);
  const [direction, setDirection] = useState<GateDirection>('entry');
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<LiveFrame>({ detections: [], at: 0, stableFrames: 0, message: '' });
  const recentScansRef = useRef<Map<string, number>>(new Map());
  const soundContextRef = useRef<AudioContext | null>(null);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const soundReadyRef = useRef(false);

  const isMonitoring = session?.status === 'monitoring';
  const movementSets = useMemo(
    () => getGateAnimalSets(session?.expected_animal_ids ?? [], events),
    [session?.expected_animal_ids, events],
  );
  const insideCount = movementSets.inside.size;
  const confirmedCount = movementSets.confirmed.size;
  const activeAlerts = useMemo(() => alerts.filter((alert) => alert.status === 'active'), [alerts]);
  const windowSecondsLeft = session?.status === 'monitoring'
    ? Math.max(0, Math.ceil((new Date(session.started_at).getTime() + session.reconciliation_window_minutes * 60_000 - clockNow) / 1_000))
    : 0;
  const reconciliationWindowComplete = Boolean(session?.status === 'monitoring' && windowSecondsLeft === 0);
  const windowCountdown = Math.floor(windowSecondsLeft / 60) + ':' + String(windowSecondsLeft % 60).padStart(2, '0');

  const refreshSessionData = useCallback(async (sessionId: string) => {
    const [nextEvents, nextAlerts] = await Promise.all([
      listGateEvents(sessionId),
      listGateAlerts(sessionId),
    ]);
    if (!mountedRef.current) return;
    setEvents(nextEvents);
    setAlerts(nextAlerts);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const scanner = scannerRef.current;
      scannerRef.current = null;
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
      void soundContextRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (!user || farmData.loading) return;
    let cancelled = false;
    setPageLoading(true);
    setPageError('');
    void (async () => {
      try {
        const activeSession = await getActiveGateSession(user.id);
        const latest = activeSession ?? await getLatestGateSession(user.id);
        if (cancelled || !latest) return;
        const [nextEvents, nextAlerts] = await Promise.all([
          listGateEvents(latest.id),
          listGateAlerts(latest.id),
        ]);
        if (cancelled) return;
        sessionRef.current = latest;
        setSession(latest);
        setEvents(nextEvents);
        setAlerts(nextAlerts);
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
        event: '*',
        schema: 'public',
        table: 'gate_alerts',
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
    const newAlert = activeAlerts.some((alert) => !seenAlertIdsRef.current.has(alert.id));
    for (const alert of alerts) seenAlertIdsRef.current.add(alert.id);
    if (newAlert) void playAlertTone();
  }, [activeAlerts, alerts, playAlertTone, soundEnabled]);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) {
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
    if (mountedRef.current) setCameraState('off');
  }, []);

  const handleQrDecoded = useCallback(async (rawValue: string) => {
    const activeSession = sessionRef.current;
    if (scanLockedRef.current || !user || !activeSession || activeSession.status !== 'monitoring') return;
    scanLockedRef.current = true;
    setQrState('detected');
    setPendingQr(null);

    const resolution = resolveFarmAnimalQr(rawValue, user.id, farmAnimals);
    if (resolution.status !== 'verified') {
      setQrState('unknown');
      setQrMessage(resolution.message);
      return;
    }

    const priorScanAt = recentScansRef.current.get(resolution.animal.id) ?? 0;
    if (Date.now() - priorScanAt < DEBOUNCE_MS) {
      setQrState('duplicate');
      setQrMessage('Duplicate scan: kakakumpirma lang ng hayop na ito. Maghintay bago muling itala.');
      return;
    }

    try {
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
      });
      setQrState('verified');
      setQrMessage('Na-verify ng Supabase at nakatali sa session. Tinitiyak pa ang species at direksyon.');
    } catch (error) {
      setQrState('unknown');
      setQrMessage(friendlyError(error));
    }
  }, [farmAnimals, user]);

  const startScanner = useCallback(async () => {
    await stopScanner();
    scanLockedRef.current = false;
    setPageError('');
    setCameraMessage('');
    setCameraState('starting');
    setDetectorState('loading');
    setQrState('waiting');
    setQrMessage('Naghihintay ng QR code.');

    try {
      await preloadLocalSpeciesDetector();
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
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context || !canvas.width || !canvas.height) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const result = await detectLocalLivestock(canvas);
        if (disposed || !mountedRef.current) return;

        const detections = result.detections
          .filter((detection) => detection.species === 'goat' || detection.species === 'sheep')
          .map((detection) => ({
            species: detection.species as 'goat' | 'sheep',
            confidence: detection.confidence ?? 0,
          }));
        const previous = frameRef.current;
        const sameSingleSpecies =
          detections.length === 1 &&
          previous.detections.length === 1 &&
          detections[0].species === previous.detections[0].species &&
          Date.now() - previous.at < 3_000;
        const nextFrame: LiveFrame = {
          detections,
          at: Date.now(),
          stableFrames: detections.length === 1
            ? (sameSingleSpecies ? previous.stableFrames + 1 : 1)
            : 0,
          message: detections.length === 0
            ? 'Ilapit ang isang kambing o tupa sa gate.'
            : detections.length > 1
              ? 'Isang hayop lang bawat scan para siguradong tugma ang QR.'
              : 'Nakita ang ' + speciesLabel(detections[0].species) + ' sa live frame.',
        };
        frameRef.current = nextFrame;
        setLiveFrame(nextFrame);
        setDetectorState('ready');
      } catch (error) {
        if (!disposed && mountedRef.current) {
          setDetectorState('error');
          setLiveFrame({
            detections: [], at: Date.now(), stableFrames: 0,
            message: friendlyError(error),
          });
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
      scanLockedRef.current = false;
      setCameraMessage('Nagtapos na ang reconciliation window. Tapusin ang session para makita ang mga hayop na kailangan ng verification.');
      setQrMessage('Tapos na ang reconciliation window.');
    });
  }, [cameraState, isMonitoring, reconciliationWindowComplete, stopScanner]);

  const startSession = useCallback(async () => {
    if (!user) return;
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
      );
      sessionRef.current = created;
      setSession(created);
      setEvents([]);
      setAlerts([]);
      seenAlertIdsRef.current.clear();
      soundReadyRef.current = true;
      await startScanner();
      toast('Nagsimula ang Smart Gate session.', 'success');
    } catch (error) {
      setPageError(friendlyError(error));
    } finally {
      setPageLoading(false);
    }
  }, [expectedAnimals, startScanner, toast, user, windowMinutes]);

  const confirmMovement = useCallback(async () => {
    if (!pendingQr || !session || !user || savingEvent) return;
    const current = frameRef.current;
    const detection = current.detections[0];
    if (
      Date.now() - current.at > MAX_FRAME_AGE_MS ||
      current.detections.length !== 1 ||
      current.stableFrames < 2 ||
      !detection ||
      detection.species !== animalSpecies(pendingQr.animal)
    ) {
      setQrMessage('Hindi pa ligtas itala: panatilihin ang isang hayop sa gitna ng gate hanggang magtugma ang QR at species.');
      return;
    }

    setSavingEvent(true);
    try {
      const result = await recordGateMovement({
        sessionId: session.id,
        verificationId: pendingQr.verificationId,
        direction,
        species: detection.species,
        confidence: detection.confidence,
        trackingId: 'qr-' + pendingQr.animal.id + '-' + Date.now(),
      });
      if (result.duplicate) {
        setQrState('duplicate');
        setQrMessage('Duplicate scan: naitala na ang parehong direksyon sa loob ng 20 segundo.');
      } else {
        recentScansRef.current.set(pendingQr.animal.id, Date.now());
        setQrState('verified');
        setQrMessage('Naitala ang ' + pendingQr.animal.name + ' bilang ' + (direction === 'entry' ? 'pumasok' : 'lumabas') + '.');
        toast('Movement recorded: ' + pendingQr.animal.tag_id, 'success');
      }
      setPendingQr(null);
      scanLockedRef.current = true;
      await refreshSessionData(session.id);
      window.setTimeout(() => {
        if (mountedRef.current) {
          scanLockedRef.current = false;
          setQrState('waiting');
          setQrMessage('Naghihintay ng susunod na QR code.');
        }
      }, 1_400);
    } catch (error) {
      setQrState('unknown');
      setQrMessage(friendlyError(error));
      setPendingQr(null);
      scanLockedRef.current = true;
    } finally {
      setSavingEvent(false);
    }
  }, [direction, pendingQr, refreshSessionData, savingEvent, session, toast, user]);

  const dismissQr = useCallback(() => {
    setPendingQr(null);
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
  const qrMatchingDetector = Boolean(
    pendingQr &&
    liveFrame.detections.length === 1 &&
    liveFrame.stableFrames >= 2 &&
    Date.now() - liveFrame.at <= MAX_FRAME_AGE_MS &&
    liveFrame.detections[0].species === animalSpecies(pendingQr.animal),
  );
  const directionCounts = {
    entry: events.filter((event) => event.direction === 'entry').length,
    exit: events.filter((event) => event.direction === 'exit').length,
  };

  return (
    <main className="livestock-gate-page">
      <div className="gate-page-heading">
        <div>
          <div className="gate-eyebrow"><Activity size={15} /> SMART LIVESTOCK GATE</div>
          <h1>Livestock Monitoring</h1>
          <p>QR ang nagtatakda ng identity; goat/sheep detector ang nagkukumpirma ng species.</p>
        </div>
        <div className={'gate-session-pill ' + (isMonitoring ? 'is-live' : '')}>
          <span className="gate-session-dot" />
          {pageLoading ? 'Loading' : isMonitoring ? 'Monitoring session' : session?.status === 'reconciled' ? 'Reconciled' : 'Not monitoring'}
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
        <StatTile label="Expected active animals" value={session?.expected_count ?? expectedAnimals.length} icon={<ShieldCheck size={21} />} accent="#238B45" />
        <StatTile label="Confirmed QR identities" value={confirmedCount} icon={<QrCode size={21} />} accent="#2563EB" />
        <StatTile label="Confirmed entries" value={session?.entered_count ?? directionCounts.entry} icon={<LogIn size={21} />} accent="#238B45" />
        <StatTile label="Confirmed exits" value={session?.exited_count ?? directionCounts.exit} icon={<LogOut size={21} />} accent="#D97706" />
        <StatTile label="Net confirmed inside" value={insideCount} icon={<DoorOpen size={21} />} accent="#0F766E" />
        <StatTile label="Needs verification" value={movementSets.missing.length} icon={<AlertTriangle size={21} />} accent={movementSets.missing.length ? '#DC2626' : '#6B7280'} />
      </div>

      <div className="gate-main-grid">
        <Card className="gate-camera-card" padding="md">
          <div className="gate-card-heading">
            <div className="gate-heading-icon"><Camera size={19} /></div>
            <div>
              <h2>Live Gate Camera</h2>
              <p>Main Gate · isang hayop bawat scan</p>
            </div>
            <span className={'gate-status-badge ' + (cameraState === 'scanning' ? 'is-good' : cameraState === 'error' ? 'is-bad' : '')}>
              <span className="gate-status-dot" />
              {cameraState === 'scanning' ? 'Camera on' : cameraState === 'starting' ? 'Starting' : cameraState === 'error' ? 'Unavailable' : 'Camera off'}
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
              <div className="gate-camera-overlay">
                <span><span className="gate-live-dot" /> LIVE</span>
                <span>{liveFrame.detections.length === 1 ? speciesLabel(liveFrame.detections[0].species) + ' · ' + Math.round(liveFrame.detections[0].confidence * 100) + '%' : liveFrame.detections.length > 1 ? liveFrame.detections.length + ' animals' : 'Waiting for animal'}</span>
              </div>
            )}
          </div>

          <div className="gate-camera-status-row">
            <span className={'gate-status-line ' + (detectorState === 'ready' ? 'good' : detectorState === 'error' ? 'bad' : '')}>
              <Activity size={15} /> Detector {detectorState === 'ready' ? 'ready · species only' : detectorState === 'loading' ? 'loading' : detectorState === 'error' ? 'error' : 'idle'}
            </span>
            <span className={'gate-status-line ' + (qrState === 'verified' ? 'good' : qrState === 'unknown' ? 'bad' : '')}>
              <QrCode size={15} /> QR {qrState}
            </span>
            <span className="gate-status-line"><Clock3 size={15} /> {liveFrame.message}</span>
          </div>

          <div className="gate-qr-result" aria-live="polite">
            <div className={'gate-qr-icon ' + (qrState === 'unknown' ? 'is-error' : qrState === 'verified' ? 'is-verified' : '')}>
              {qrState === 'unknown' ? <AlertTriangle size={19} /> : qrState === 'verified' ? <CheckCircle2 size={19} /> : <QrCode size={19} />}
            </div>
            <div className="gate-qr-copy">
              <strong>{pendingQr ? pendingQr.animal.name + ' · ' + pendingQr.animal.tag_id : qrMessage}</strong>
              <span>{pendingQr ? speciesLabel(pendingQr.animal.species) + (pendingQr.animal.breed ? ' · ' + pendingQr.animal.breed : '') : qrState === 'unknown' ? 'Hindi itatala ang scan na ito.' : 'Susuriin ang QR sa registered animals ng kasalukuyang bukid.'}</span>
            </div>
            {pendingQr && qrState !== 'duplicate' && <Button size="sm" onClick={confirmMovement} loading={savingEvent} disabled={!qrMatchingDetector} leftIcon={<Check size={15} />}>Kumpirmahin ang galaw</Button>}
            {(qrState === 'unknown' || qrState === 'duplicate' || pendingQr) && <Button variant="ghost" size="sm" onClick={dismissQr} leftIcon={<X size={15} />}>Dismiss</Button>}
          </div>

          <div className="gate-direction-row">
            <div>
              <strong>Gate direction</strong>
              <span>Piliin ang direksyon ng controlled one-way passage.</span>
            </div>
            <div className="gate-direction-switch" role="group" aria-label="Gate direction">
              <button type="button" className={direction === 'entry' ? 'selected' : ''} onClick={() => setDirection('entry')} disabled={!isMonitoring || savingEvent}>
                <LogIn size={16} /> Entry
              </button>
              <button type="button" className={direction === 'exit' ? 'selected' : ''} onClick={() => setDirection('exit')} disabled={!isMonitoring || savingEvent}>
                <LogOut size={16} /> Exit
              </button>
            </div>
          </div>

          <div className="gate-camera-actions">
            {!isMonitoring ? (
              <Button size="lg" fullWidth onClick={startSession} loading={pageLoading || farmData.loading} leftIcon={<Play size={17} />}>
                Start monitoring session
              </Button>
            ) : cameraState === 'scanning' ? (
              <Button variant="secondary" size="lg" fullWidth onClick={() => { void stopScanner(); setPendingQr(null); scanLockedRef.current = false; }} leftIcon={<Pause size={17} />}>
                Pause camera
              </Button>
            ) : (
              <Button size="lg" fullWidth onClick={startScanner} loading={cameraState === 'starting'} leftIcon={<Play size={17} />}>
                Resume camera
              </Button>
            )}
            {cameraState === 'error' && isMonitoring && <Button variant="outline" onClick={startScanner} leftIcon={<RefreshCw size={16} />}>Try again</Button>}
          </div>

          {cameraState === 'scanning' && (
            <p className="gate-model-note">
              Existing local goat/sheep ONNX detector · YOLOv8n species model. It does not identify individual animals.
            </p>
          )}
        </Card>

        <div className="gate-side-column">
          <Card className="gate-session-card">
            <div className="gate-card-heading">
              <div className="gate-heading-icon"><ShieldCheck size={19} /></div>
              <div><h2>Session & reconciliation</h2><p>Expected herd is snapshotted when monitoring starts.</p></div>
            </div>
            <div className="gate-session-facts">
              <div><span>Current gate</span><strong>Main Gate</strong></div>
              <div><span>Active herd at start</span><strong>{session?.expected_count ?? expectedAnimals.length} animals</strong></div>
              {session && <div><span>Started</span><strong>{new Date(session.started_at).toLocaleString('fil-PH')}</strong></div>}
              {isMonitoring && <div><span>Window remaining</span><strong>{reconciliationWindowComplete ? 'Ready to reconcile' : windowCountdown}</strong></div>}
              <div><span>Reconciliation window</span>
                {session
                  ? <strong>{session.reconciliation_window_minutes} minutes</strong>
                  : <select value={windowMinutes} onChange={(event) => setWindowMinutes(Number(event.target.value))} aria-label="Reconciliation window">
                      <option value={15}>15 minutes</option><option value={30}>30 minutes</option>
                      <option value={60}>1 hour</option><option value={120}>2 hours</option>
                    </select>}
              </div>
            </div>
            {isMonitoring && (
              <div className="gate-reconcile-box">
                <p>{reconciliationWindowComplete ? 'Nakumpleto na ng caretaker ang napiling reconciliation window. Ihahambing ngayon ang verified QR identities sa expected herd.' : 'Hintayin ang buong reconciliation window (' + windowCountdown + ' ang natitira). Hindi ituturing na unaccounted ang hayop mula sa isang frame lang.'}</p>
                {!confirmFinish ? (
                  <Button variant="outline" fullWidth disabled={!reconciliationWindowComplete} onClick={() => setConfirmFinish(true)} leftIcon={<CheckCircle2 size={16} />}>Finish reconciliation</Button>
                ) : (
                  <div className="gate-confirm-box">
                    <strong>Kumpirmahin ang pagtatapos?</strong>
                    <span>Ang hindi na-scan ay lalagyan lang ng “Needs verification,” hindi permanenteng missing.</span>
                    <div><Button size="sm" onClick={onFinishSession} loading={finishing}>Confirm finish</Button><Button size="sm" variant="ghost" onClick={() => setConfirmFinish(false)}>Back</Button></div>
                  </div>
                )}
                {!confirmCancel ? (
                  <button className="gate-cancel-link" type="button" onClick={() => setConfirmCancel(true)}>Cancel this session</button>
                ) : (
                  <div className="gate-confirm-box is-cancel">
                    <strong>Kanselahin ang session?</strong><span>Mananatili ang mga movement log.</span>
                    <div><Button size="sm" variant="danger" onClick={onCancelSession} loading={finishing}>Confirm cancel</Button><Button size="sm" variant="ghost" onClick={() => setConfirmCancel(false)}>Back</Button></div>
                  </div>
                )}
              </div>
            )}
            {session?.status === 'reconciled' && (
              <div className={'gate-finish-summary ' + (session.missing_count ? 'has-missing' : '')}>
                <CheckCircle2 size={18} />
                <span>{session.missing_count ? session.missing_count + ' animal(s) need verification.' : 'Lahat ng expected na animal ay na-verify.'}</span>
              </div>
            )}
            {session && session.status !== 'monitoring' && (
              <Button fullWidth onClick={startSession} loading={pageLoading || farmData.loading} leftIcon={<Play size={16} />}>
                Start new session
              </Button>
            )}
          </Card>

          <Card className="gate-sound-card">
            <div className="gate-card-heading">
              <div className="gate-heading-icon"><Bell size={18} /></div>
              <div><h2>Alert sound</h2><p>One short tone for each new active alert.</p></div>
            </div>
            <div className="gate-sound-actions">
              <Button variant={soundEnabled ? 'success' : 'secondary'} size="sm" onClick={() => { void toggleSound(); }} leftIcon={soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}>
                {soundEnabled ? 'Unmuted' : 'Muted'}
              </Button>
              <Button variant="ghost" size="sm" onClick={runSoundTest} leftIcon={<Volume2 size={16} />}>Test sound</Button>
            </div>
          </Card>
        </div>
      </div>

      <div className="gate-lower-grid">
        <Card className="gate-movement-card">
          <div className="gate-card-heading">
            <div className="gate-heading-icon"><Activity size={18} /></div>
            <div><h2>Recent movement logs</h2><p>Only saved after registered QR, stable matching species, direction, and server deduplication.</p></div>
            {session && <span className="gate-count-pill">{events.length}</span>}
          </div>
          {events.length === 0 ? (
            <div className="gate-empty-state"><QrCode size={23} /><span>Wala pang confirmed movement sa session na ito.</span></div>
          ) : (
            <div className="gate-events-list">
              {events.slice(0, 12).map((event) => {
                const animal = accountAnimal(event.animal_id);
                return (
                  <div className="gate-event-row" key={event.id}>
                    <span className={'gate-direction-icon ' + event.direction}>
                      {event.direction === 'entry' ? <LogIn size={16} /> : <LogOut size={16} />}
                    </span>
                    <div className="gate-event-animal">
                      <strong>{animal?.name ?? 'Registered animal'}</strong>
                      <span>{animal?.tag_id ?? event.animal_id.slice(0, 8)} · {speciesLabel(event.species_detected)} · {Math.round(event.confidence * 100)}%</span>
                    </div>
                    <span className="gate-event-time">{formatTime(event.created_at)}</span>
                    <ChevronRight size={15} className="gate-event-chevron" />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className={'gate-alerts-card ' + (activeAlerts.length ? 'has-active-alerts' : '')}>
          <div className="gate-card-heading">
            <div className={'gate-heading-icon ' + (activeAlerts.length ? 'alert-icon' : '')}><AlertTriangle size={18} /></div>
            <div><h2>Unaccounted animal alerts</h2><p>Unaccounted means “needs verification” until a caretaker confirms.</p></div>
            {activeAlerts.length > 0 && <span className="gate-alert-count">{activeAlerts.length}</span>}
          </div>
          {alerts.length === 0 ? (
            <div className="gate-empty-state"><ShieldCheck size={23} /><span>{session?.status === 'reconciled' ? 'Walang unaccounted animal sa session na ito.' : 'Walang active alerts. Tapusin ang reconciliation para maikumpara ang herd.'}</span></div>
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
                      <small>{alert.status === 'active' ? 'Active · Needs verification' : alert.status === 'acknowledged' ? 'Acknowledged' : 'Resolved'}</small>
                    </div>
                    {alert.status !== 'resolved' && (
                      <div className="gate-alert-actions">
                        {alert.status === 'active' && <button type="button" disabled={alertBusyId === alert.id} onClick={() => { void updateAlert(alert, 'acknowledged'); }}>Acknowledge</button>}
                        <button type="button" className="resolve" disabled={alertBusyId === alert.id} onClick={() => { void updateAlert(alert, 'resolved'); }}>Resolve</button>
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
        <span>QR establishes the individual identity; the model only detects goat/sheep species. Use a controlled one-way passage and scan one animal at a time. No scan is treated as a diagnosis or a permanent lost-animal report.</span>
      </div>
    </main>
  );
}
