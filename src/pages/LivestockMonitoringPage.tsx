import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Circle,
  DoorOpen,
  Download,
  Eye,
  LoaderCircle,
  LogIn,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Tag,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { CameraGatewayStatusCard } from '../components/gate/CameraGatewayStatusCard';
import { isAdminRole, useAuth } from '../lib/auth';
import { useFarmData } from '../lib/useFarmData';
import { useToast } from '../components/ui/Toast';
import { supabase } from '../lib/supabase';
import { isSupabaseAuthUserId } from '../lib/supabaseIdentity';
import {
  captureGateActivityFrame,
  detectGateLivestock,
  getFarmCameraCount,
  getFarmCameraGateSettings,
  GateDetectionRequestError,
  getGateActivityStatus,
  getGateDetectorDiagnostics,
  predictGateActivity,
  waitForGateDetector,
  type GateActivityFrame,
  type GateActivityLabel,
  type GateDetectorStatus,
  type GatePrediction,
} from '../lib/gateDetection';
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
  listGateDetectionSightings,
  listGateEvents,
  recordGateDetectionSighting,
  recordGateCameraCrossing,
  setGateAlertStatus,
  startGateSession,
  syncGateLiveTracks,
  type GateAlert,
  type GateCameraCrossing,
  type GateCameraMetrics,
  type GateDetectionSighting,
  type GateEvent,
  type GateSession,
} from '../lib/gateMonitoring';
import { shouldPlayNewActiveAlertSound } from '../lib/gateDomain';
import { GateAnimalTracker, type GateFlow, type GateTrack } from '../lib/gateTracking';
import { matchDetectionToTrack } from '../lib/gateQrAssociation';
import { createFarmCameraStreamTicket, getFarmCameraStatus, isFarmCameraActive, refreshFarmCameraStreamTicket, streamFarmCameraFrames, type FarmCameraStatus } from '../lib/cameraStream';
import {
  cancelFarmCountingSession,
  loadFarmCountingOverview,
  startFarmCountingSession,
  type CameraCountingOverview,
  type CameraCountingSession,
} from '../lib/cameraCounting';
import type { Animal } from '../types';
import './LivestockMonitoringPage.css';

const MAX_FRAME_AGE_MS = 2_500;
const TRACK_BOX_RETENTION_MS = 5_000;
// Pace farm camera detections to keep the live preview responsive.
const DETECTION_INTERVAL_MS = 500;
const MAX_DETECTION_FRAME_EDGE = 960;
type CameraState = 'off' | 'starting' | 'scanning' | 'error';
type DetectorState = 'idle' | 'loading' | 'ready' | 'error';
type ActivityState = 'idle' | 'checking' | 'waiting' | 'buffering' | 'estimating' | 'ready' | 'unavailable' | 'unsupported';

interface FarmCameraFrameWaiter {
  epoch: number;
  resolve: () => void;
  reject: (error: Error) => void;
}

interface LiveFrame {
  detections: Array<{
    species: 'goat' | 'sheep';
    confidence: number;
    box: [number, number, number, number];
  }>;
  tracks: GateTrack[];
  at: number;
  message: string;
  image?: { width: number; height: number };
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid input syntax for type uuid/i.test(message)) {
    return 'Hindi makakonekta ang account sa tala ng bukid. Mag-sign in muli o humingi ng tulong sa tagapangasiwa.';
  }
  if (/permission|denied|notallowed/i.test(message)) return 'Hindi pinayagan ang camera. I-enable ang camera permission sa browser settings.';
  if (/no camera|notfound|device/i.test(message)) return 'Walang camera na makita sa device na ito.';
  if (/relation .* does not exist|schema cache|could not find the table/i.test(message)) {
    return 'Hindi pa handa ang talaan ng gate. Humingi ng tulong sa tagapangasiwa.';
  }
  return 'May aberya sa camera. Subukang muli.';
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('fil-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

function getRecordingMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return [
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ].find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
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
  const location = useLocation();
  const navigate = useNavigate();
  const navigationState = location.state as { animalId?: string } | null;
  const requestedAnimalId = navigationState?.animalId
    ?? new URLSearchParams(location.search).get('animalId')
    ?? undefined;
  const { user, role } = useAuth();
  const farmData = useFarmData();
  const toast = useToast();
  const farmAnimals = useMemo(
    () => user ? farmData.animals.filter((animal) => animal.user_id === user.id) : [],
    [farmData.animals, user],
  );
  const expectedAnimals = useMemo(() => {
    const activeHerd = getActiveAnimals(farmAnimals);
    if (!requestedAnimalId) return activeHerd;
    const requested = activeHerd.find((animal) => animal.id === requestedAnimalId && animal.user_id === user?.id);
    return requested ? [requested] : [];
  }, [farmAnimals, requestedAnimalId, user?.id]);
  const canEditFarmGateSettings = role === 'farm_manager' || isAdminRole(role);

  const [session, setSession] = useState<GateSession | null>(null);
  const [events, setEvents] = useState<GateEvent[]>([]);
  const [cameraCrossings, setCameraCrossings] = useState<GateCameraCrossing[]>([]);
  const [detectionSightings, setDetectionSightings] = useState<GateDetectionSighting[]>([]);
  const [detectionHistoryLoading, setDetectionHistoryLoading] = useState(true);
  const [detectionHistoryError, setDetectionHistoryError] = useState('');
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
  const cameraSource = 'farm';
  const [farmCameraStreamActive, setFarmCameraStreamActive] = useState(false);
  const [farmCameraStreamVersion, setFarmCameraStreamVersion] = useState(0);
  const [cameraTestMode, setCameraTestMode] = useState(false);
  const [farmCountingOverview, setFarmCountingOverview] = useState<CameraCountingOverview | null>(null);
  const [farmCountingError, setFarmCountingError] = useState('');
  const [farmCountingLoading, setFarmCountingLoading] = useState(true);
  const [farmCountingSaving, setFarmCountingSaving] = useState(false);
  const [farmCountingPeriodHours, setFarmCountingPeriodHours] = useState(12);
  const [selectedFarmSessionId, setSelectedFarmSessionId] = useState('');
  const [showFarmEndCountConfirm, setShowFarmEndCountConfirm] = useState(false);
  const [farmCompletionPopup, setFarmCompletionPopup] = useState<CameraCountingSession | null>(null);
  const [farmCameraLastConnectedAt, setFarmCameraLastConnectedAt] = useState<string | null>(null);
  const [farmCameraServerActive, setFarmCameraServerActive] = useState(false);
  const [farmRuntimeStatus, setFarmRuntimeStatus] = useState<FarmCameraStatus | null>(null);
  const [farmGatewayOnline, setFarmGatewayOnline] = useState<boolean | null>(null);
  const [farmGatewayLastSeenAt, setFarmGatewayLastSeenAt] = useState<string | null>(null);
  const [farmGateLineY, setFarmGateLineY] = useState(0.55);
  const [farmGateSettingsReady, setFarmGateSettingsReady] = useState(false);
  const [farmGateSettingsRevision, setFarmGateSettingsRevision] = useState(0);
  const [farmGateGatewayAcknowledged, setFarmGateGatewayAcknowledged] = useState(false);
  const [farmGateSettingsError, setFarmGateSettingsError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingError, setRecordingError] = useState('');
  const [cameraFrameSize, setCameraFrameSize] = useState({ width: 0, height: 0 });
  const [farmCameraStreamSize, setFarmCameraStreamSize] = useState({ width: 16, height: 9 });
  const [detectorState, setDetectorState] = useState<DetectorState>('idle');
  const [detectorStatus, setDetectorStatus] = useState<GateDetectorStatus | null>(null);
  const [detectorDiagnosticsError, setDetectorDiagnosticsError] = useState('');
  const [activityState, setActivityState] = useState<ActivityState>('idle');
  const [activityMessage, setActivityMessage] = useState('Handa kapag nagsimula ang camera.');
  const [activityEstimate, setActivityEstimate] = useState<{ label: GateActivityLabel; trackingId: string } | null>(null);
  const [liveFrame, setLiveFrame] = useState<LiveFrame>({
    detections: [], tracks: [], at: 0, message: 'Hihintayin ang live camera.',
  });
  const [cameraOrientation, setCameraOrientation] = useState<GateFlow>('top-to-bottom');
  const [crossingTotal, setCrossingTotal] = useState(0);
  const [windowMinutes, setWindowMinutes] = useState(60);
  const [clockNow, setClockNow] = useState(Date.now());
  const [savingEvent, setSavingEvent] = useState(false);
  const movementSaveInFlightRef = useRef(false);
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [alertBusyId, setAlertBusyId] = useState<string | null>(null);

  const farmAutoStartUserRef = useRef<string | null>(null);
  const farmCompletionSeenRef = useRef<Set<string>>(new Set());
  const cameraFrameRef = useRef<HTMLDivElement | null>(null);
  const farmCameraImageRef = useRef<HTMLImageElement | null>(null);
  const farmCameraStreamControllerRef = useRef<AbortController | null>(null);
  const farmCameraFrameUrlRef = useRef<string | null>(null);
  const farmCameraFrameWaiterRef = useRef<FarmCameraFrameWaiter | null>(null);
  const farmCameraStreamEpochRef = useRef(0);
  const farmCameraBrowserReadyRef = useRef(false);
  const lastFarmCameraFrameAtRef = useRef(0);
  const recordingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingAnimationRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef(0);
  const sessionRef = useRef<GateSession | null>(null);
  const mountedRef = useRef(true);
  const inferenceBusyRef = useRef(false);
  const lastFarmInferenceSequenceRef = useRef(0);
  const detectionPauseUntilRef = useRef(0);
  const transientDetectionFailuresRef = useRef(0);
  const activityEnabledRef = useRef(false);
  const activityBusyRef = useRef(false);
  const activityEpochRef = useRef(0);
  const activityFramesRef = useRef<GateActivityFrame[]>([]);
  const activityTrackIdRef = useRef<string | null>(null);
  const lastActivityFrameAtRef = useRef(0);
  const liveSyncBusyRef = useRef(false);
  const lastLiveSyncAtRef = useRef(0);
  const sightingPersistedAtRef = useRef<Map<string, number>>(new Map());
  const sightingSaveInFlightRef = useRef<Set<string>>(new Set());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef(new GateAnimalTracker(cameraOrientation));
  const cameraOrientationRef = useRef(cameraOrientation);
  const configureCameraFlow = useCallback((flow: GateFlow) => {
    if (cameraOrientationRef.current !== flow) trackerRef.current = new GateAnimalTracker(flow);
    cameraOrientationRef.current = flow;
    setCameraOrientation(flow);
  }, []);
  const frameRef = useRef<LiveFrame>({ detections: [], tracks: [], at: 0, message: '' });
  const soundContextRef = useRef<AudioContext | null>(null);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const soundReadyRef = useRef(false);

  const isMonitoring = session?.status === 'monitoring';
  const isCameraMonitoring = isMonitoring || cameraTestMode;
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
    () => liveFrame.tracks.filter((track) =>
      track.consecutiveMisses === 0 && clockNow - track.lastSeenAt <= MAX_FRAME_AGE_MS,
    ),
    [clockNow, liveFrame],
  );
  const retainedBoxTracks = useMemo(
    () => liveFrame.tracks.filter((track) =>
      track.confirmed && clockNow - track.lastSeenAt <= TRACK_BOX_RETENTION_MS,
    ),
    [clockNow, liveFrame],
  );
  const detectionOverlayStyle = useMemo<CSSProperties>(() => {
    const image = liveFrame.image ?? (cameraSource === 'farm' ? farmCameraStreamSize : undefined);
    const { width: frameWidth, height: frameHeight } = cameraFrameSize;
    if (!image?.width || !image.height || !frameWidth || !frameHeight) return { display: 'none' };
    // Keep bounding boxes aligned with the pixels actually visible after CSS object-fit.
    const fit = cameraSource === 'farm' ? 'contain' : 'cover';
    const scale = fit === 'cover'
      ? Math.max(frameWidth / image.width, frameHeight / image.height)
      : Math.min(frameWidth / image.width, frameHeight / image.height);
    const drawnWidth = image.width * scale;
    const drawnHeight = image.height * scale;
    return {
      width: `${drawnWidth}px`,
      height: `${drawnHeight}px`,
      left: `${(frameWidth - drawnWidth) / 2}px`,
      top: `${(frameHeight - drawnHeight) / 2}px`,
    };
  }, [cameraFrameSize, cameraSource, farmCameraStreamSize, liveFrame.image]);
  const expectedForSession = useMemo(() => {
    if (session?.status !== 'monitoring') return expectedAnimals;
    const expectedIds = new Set(sessionSummary?.expected_animal_ids ?? session.expected_animal_ids);
    return getActiveAnimals(farmAnimals.filter((animal) => expectedIds.has(animal.id)));
  }, [expectedAnimals, farmAnimals, session, sessionSummary?.expected_animal_ids]);
  const sessionRosterAnimals = useMemo(() => {
    if (!session) return [];
    const expectedIds = new Set(session.expected_animal_ids);
    return getActiveAnimals(farmAnimals.filter((animal) => expectedIds.has(animal.id)));
  }, [farmAnimals, session]);
  const expectedCount = session?.status === 'monitoring'
    ? sessionSummary?.expected_animal_ids.length ?? session.expected_count
    : expectedAnimals.length;
  const windowSecondsLeft = session?.status === 'monitoring'
    ? Math.max(0, Math.ceil((new Date(session.started_at).getTime() + session.reconciliation_window_minutes * 60_000 - clockNow) / 1_000))
    : 0;
  const reconciliationWindowComplete = Boolean(session?.status === 'monitoring' && windowSecondsLeft === 0);
  const windowCountdown = Math.floor(windowSecondsLeft / 60) + ':' + String(windowSecondsLeft % 60).padStart(2, '0');
  const detectionActive = cameraState === 'scanning'
    && detectorState === 'ready'
    && (cameraSource === 'farm' || (isCameraMonitoring && !reconciliationWindowComplete));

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
    let nextSightings: GateDetectionSighting[] | null = null;
    try {
      nextSightings = await listGateDetectionSightings(sessionId);
    } catch (error) {
      setDetectionHistoryError('Hindi muna makuha ang detection history. Ilapat ang kinakailangang database update o subukan muli mamaya.');
      console.error('Hindi makuha ang camera detection history.', error);
    }
    if (!mountedRef.current) return;
    const flow = nextSession.entry_flow === 'bottom-to-top' ? 'bottom-to-top' : 'top-to-bottom';
    configureCameraFlow(flow);
    sessionRef.current = nextSession;
    setSession(nextSession);
    setEvents(nextEvents);
    setCameraCrossings(nextCrossings);
    if (nextSightings) {
      setDetectionSightings(nextSightings);
      setDetectionHistoryError('');
    }
    setDetectionHistoryLoading(false);
    setCameraMetrics(nextMetrics);
    setCrossingTotal(nextMetrics.crossing_count);
    setAlerts(nextAlerts);
    setSessionSummary(nextSummary);
  }, [configureCameraFlow]);

  const refreshDetectionSightings = useCallback(async (sessionId: string) => {
    try {
      const nextSightings = await listGateDetectionSightings(sessionId);
      if (!mountedRef.current) return;
      setDetectionSightings(nextSightings);
      setDetectionHistoryError('');
    } catch (error) {
      if (!mountedRef.current) return;
      setDetectionHistoryError('Hindi muna makuha ang detection history. Subukan muli mamaya.');
      console.error('Hindi makuha ang camera detection history.', error);
    } finally {
      if (mountedRef.current) setDetectionHistoryLoading(false);
    }
  }, []);
  useEffect(() => {
    const frame = cameraFrameRef.current;
    if (!frame) return;
    if (typeof ResizeObserver === 'undefined') {
      const rect = frame.getBoundingClientRect();
      setCameraFrameSize({ width: rect.width, height: rect.height });
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setCameraFrameSize((current) => current.width === width && current.height === height ? current : { width, height });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let loadedSuccessfully = false;
    setFarmGateSettingsReady(false);
    setFarmGateSettingsError('');
    const refreshSettings = async () => {
      try {
        const settings = await getFarmCameraGateSettings();
        if (cancelled) return;
        loadedSuccessfully = true;
        setFarmGateLineY(settings.gate_line_y);
        setFarmGateSettingsRevision(settings.revision ?? 0);
        setFarmGateGatewayAcknowledged(settings.gateway_acknowledged ?? false);
        setFarmGateSettingsError('');
      } catch {
        if (!cancelled && !loadedSuccessfully) {
          setFarmGateSettingsError('Hindi makuha ang naka-save na configuration ng counting line.');
        }
      } finally {
        if (!cancelled) setFarmGateSettingsReady(true);
      }
    };
    void refreshSettings();
    const timer = window.setInterval(() => { void refreshSettings(); }, 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user?.id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      farmCameraStreamEpochRef.current += 1;
      farmCameraStreamControllerRef.current?.abort();
      farmCameraStreamControllerRef.current = null;
      farmCameraFrameWaiterRef.current?.reject(new Error('Camera startup was cancelled.'));
      farmCameraFrameWaiterRef.current = null;
      if (farmCameraFrameUrlRef.current) URL.revokeObjectURL(farmCameraFrameUrlRef.current);
      farmCameraFrameUrlRef.current = null;
      farmCameraImageRef.current?.removeAttribute('src');
      const activeSession = sessionRef.current;
      if (activeSession?.status === 'monitoring') {
        void clearGateLiveTracks(activeSession.id).catch(() => undefined);
      }
      trackerRef.current.reset();
      void soundContextRef.current?.close();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      }
      if (recordingAnimationRef.current !== null) {
        window.cancelAnimationFrame(recordingAnimationRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user || cameraSource !== 'farm') return;
    let cancelled = false;
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const overview = await loadFarmCountingOverview(selectedFarmSessionId || undefined);
        if (cancelled) return;
        setFarmCountingOverview(overview);
        setFarmCountingError('');
        if (!selectedFarmSessionId && overview.selected_session_id) {
          setSelectedFarmSessionId(overview.selected_session_id);
        }
        const completed = overview.sessions.find((session) => session.status === 'COMPLETE');
        if (completed) {
          const key = `alpasfarm:counting-complete:${completed.id}`;
          let alreadyShown = false;
          try { alreadyShown = window.localStorage.getItem(key) === 'shown'; } catch { /* Popup is still guarded for this page lifetime. */ }
          if (!alreadyShown && !farmCompletionSeenRef.current.has(completed.id)) {
            farmCompletionSeenRef.current.add(completed.id);
            try { window.localStorage.setItem(key, 'shown'); } catch { /* Keep the popup available if storage is disabled. */ }
            setFarmCompletionPopup(completed);
          }
        }
      } catch (error) {
        if (!cancelled) setFarmCountingError(error instanceof Error ? error.message : 'Hindi makuha ang bilang mula sa database.');
      } finally {
        loading = false;
        if (!cancelled) setFarmCountingLoading(false);
      }
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 2_500);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [cameraSource, selectedFarmSessionId, user?.id]);

  useEffect(() => {
    if (!user || cameraSource !== 'farm') return;
    let cancelled = false;
    const refreshStatus = () => {
      void getFarmCameraStatus().then((status) => {
        if (!cancelled) {
          setFarmCameraLastConnectedAt(status.last_frame_at);
          setFarmCameraServerActive(status.stream_connected);
          setFarmRuntimeStatus(status);
          setFarmGatewayOnline(status.gateway_online);
          setFarmGatewayLastSeenAt(status.gateway_last_seen_at);
        }
      }).catch(() => undefined);
    };
    refreshStatus();
    const timer = window.setInterval(refreshStatus, 10_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshStatus();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [cameraSource, user?.id]);

  useEffect(() => {
    if (!user || farmData.loading) return;
    if (!isSupabaseAuthUserId(user.id)) {
      setPageError('Hindi makakonekta ang account sa tala ng bukid. Mag-sign in muli o humingi ng tulong sa tagapangasiwa.');
      setPageLoading(false);
      return;
    }
    let cancelled = false;
    setPageLoading(true);
    setDetectionHistoryLoading(true);
    setDetectionHistoryError('');
    setPageError('');
    void (async () => {
      try {
        const activeSession = await getActiveGateSession(user.id);
        const latest = activeSession ?? await getLatestGateSession(user.id);
        if (cancelled) return;
        if (!latest) {
          setDetectionSightings([]);
          setDetectionHistoryLoading(false);
          return;
        }
        const [nextEvents, nextAlerts, nextSummary, nextCrossings, nextMetrics] = await Promise.all([
          listGateEvents(latest.id),
          listGateAlerts(latest.id),
          getGateSessionSummary(latest.id),
          listGateCameraCrossings(latest.id),
          getGateCameraMetrics(latest.id),
        ]);
        if (cancelled) return;
        let nextSightings: GateDetectionSighting[] | null = null;
        try {
          nextSightings = await listGateDetectionSightings(latest.id);
        } catch (error) {
          setDetectionHistoryError('Hindi muna makuha ang detection history. Ilapat ang kinakailangang database update o subukan muli mamaya.');
          console.error('Hindi makuha ang camera detection history.', error);
        }
        if (cancelled) return;
        const flow = latest.entry_flow === 'bottom-to-top' ? 'bottom-to-top' : 'top-to-bottom';
        configureCameraFlow(flow);
        sessionRef.current = latest;
        setSession(latest);
        setEvents(nextEvents);
        setCameraCrossings(nextCrossings);
        if (nextSightings) {
          setDetectionSightings(nextSightings);
          setDetectionHistoryError('');
        }
        setDetectionHistoryLoading(false);
        setCameraMetrics(nextMetrics);
        setCrossingTotal(nextMetrics.crossing_count);
        setAlerts(nextAlerts);
        setSessionSummary(nextSummary);
        seenAlertIdsRef.current = new Set(nextAlerts.map((alert) => alert.id));
        soundReadyRef.current = true;
      } catch (error) {
        if (!cancelled) {
          setPageError(friendlyError(error));
          setDetectionHistoryError('Hindi muna makuha ang detection history. Subukan muli mamaya.');
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
          setDetectionHistoryLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [configureCameraFlow, farmData.loading, user]);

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
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'gate_detection_sightings',
        filter: 'session_id=eq.' + session.id,
      }, () => { void refreshDetectionSightings(session.id); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [refreshDetectionSightings, refreshSessionData, session?.id, user]);

  useEffect(() => {
    if (!isMonitoring && cameraState !== 'scanning') return;
    const interval = window.setInterval(() => setClockNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [cameraState, isMonitoring]);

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

  const stopVideoRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  const startVideoRecording = useCallback(() => {
    setRecordingError('');
    try {
      const mimeType = getRecordingMimeType();
      if (!mimeType) throw new Error('Hindi suportado ng browser ang video recording. Gumamit ng Chrome, Edge, o Firefox na updated.');

      let stream: MediaStream;
      {
        const image = farmCameraImageRef.current;
        if (!image?.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
          throw new Error('Hintaying lumabas ang live frame bago mag-record.');
        }
        const canvas = recordingCanvasRef.current ?? document.createElement('canvas');
        recordingCanvasRef.current = canvas;
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        if (!context || typeof canvas.captureStream !== 'function') {
          throw new Error('Hindi makapag-record ng farm feed ang browser na ito.');
        }
        let lastDrawAt = 0;
        const drawFrame = () => {
          const now = performance.now();
          if (now - lastDrawAt >= 100 && image.complete && image.naturalWidth > 0) {
            if (canvas.width !== image.naturalWidth || canvas.height !== image.naturalHeight) {
              canvas.width = image.naturalWidth;
              canvas.height = image.naturalHeight;
            }
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            lastDrawAt = now;
          }
          recordingAnimationRef.current = window.requestAnimationFrame(drawFrame);
        };
        drawFrame();
        stream = canvas.captureStream(10);
      }

      recordingStreamRef.current = stream;
      const recorder = new MediaRecorder(stream, { mimeType });
      recordingChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setRecordingError('Nagkaroon ng problema sa pag-record. Subukan muli.');
        stopVideoRecording();
      };
      recorder.onstop = () => {
        const chunks = recordingChunksRef.current;
        recordingChunksRef.current = [];
        mediaRecorderRef.current = null;
        if (recordingAnimationRef.current !== null) {
          window.cancelAnimationFrame(recordingAnimationRef.current);
          recordingAnimationRef.current = null;
        }
        recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        if (mountedRef.current) {
          setIsRecording(false);
          setRecordingSeconds(0);
        }

        if (chunks.length === 0) {
          if (mountedRef.current) setRecordingError('Walang video data na na-save. Subukan muli habang may live feed.');
          return;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
        const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
        const filename = `alpasfarm-camera-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
        const url = URL.createObjectURL(blob);
        const download = document.createElement('a');
        download.href = url;
        download.download = filename;
        document.body.appendChild(download);
        download.click();
        download.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        if (mountedRef.current) toast('Na-save ang video sa device bilang ' + filename, 'success');
      };
      recorder.start(1_000);
      recordingStartedAtRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
    } catch (error) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      if (recordingAnimationRef.current !== null) {
        window.cancelAnimationFrame(recordingAnimationRef.current);
        recordingAnimationRef.current = null;
      }
      setRecordingError(error instanceof Error ? error.message : 'Hindi masimulan ang video recording.');
    }
  }, [cameraSource, stopVideoRecording, toast]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - recordingStartedAtRef.current) / 1_000));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const stopScanner = useCallback(async () => {
    stopVideoRecording();
    farmCameraStreamEpochRef.current += 1;
    farmCameraStreamControllerRef.current?.abort();
    farmCameraStreamControllerRef.current = null;
    farmCameraFrameWaiterRef.current?.reject(new Error('Camera startup was cancelled.'));
    farmCameraFrameWaiterRef.current = null;
    farmCameraBrowserReadyRef.current = false;
    lastFarmCameraFrameAtRef.current = 0;
    if (farmCameraFrameUrlRef.current) URL.revokeObjectURL(farmCameraFrameUrlRef.current);
    farmCameraFrameUrlRef.current = null;
    farmCameraImageRef.current?.removeAttribute('src');
    setCameraMessage('');
    activityEpochRef.current += 1;
    activityEnabledRef.current = false;
    activityBusyRef.current = false;
    activityFramesRef.current = [];
    activityTrackIdRef.current = null;
    lastActivityFrameAtRef.current = 0;
    setActivityEstimate(null);
    setActivityState('idle');
    setActivityMessage('Handa kapag nagsimula ang camera.');
    const activeSession = sessionRef.current;
    const clearLiveTracks = () => {
      if (activeSession?.status === 'monitoring') {
        lastLiveSyncAtRef.current = 0;
        void clearGateLiveTracks(activeSession.id).catch(() => undefined);
      }
    };
    setFarmCameraStreamActive(false);
    clearLiveTracks();
    const stoppedFrame = { detections: [], tracks: [], at: Date.now(), message: 'Camera is off.' };
    frameRef.current = stoppedFrame;
    if (mountedRef.current) setLiveFrame(stoppedFrame);
    if (mountedRef.current) setCameraState('off');
  }, [stopVideoRecording]);

  const startScanner = useCallback(async (): Promise<boolean> => {
    await stopScanner();
    const farmStreamEpoch = ++farmCameraStreamEpochRef.current;
    activityEpochRef.current += 1;
    activityFramesRef.current = [];
    activityTrackIdRef.current = null;
    activityEnabledRef.current = false;
    activityBusyRef.current = false;
    setActivityEstimate(null);
    setActivityState('unsupported');
    setActivityMessage('CCTV counting is based on tracked gate entries.');
    setPageError('');
    setCameraMessage('');
    setCameraState('starting');
    setDetectorState('ready');
    lastFarmInferenceSequenceRef.current = 0;

    if (!mountedRef.current) return false;
    try {
      await createFarmCameraStreamTicket();
      if (!mountedRef.current || farmCameraStreamEpochRef.current !== farmStreamEpoch) return false;
      farmCameraBrowserReadyRef.current = false;
      lastFarmCameraFrameAtRef.current = 0;
      const firstFrame = new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          if (farmCameraFrameWaiterRef.current?.epoch !== farmStreamEpoch) return;
          farmCameraFrameWaiterRef.current = null;
          reject(new Error('Camera connected, but no video frame arrived.'));
        }, 15_000);
        farmCameraFrameWaiterRef.current = {
          epoch: farmStreamEpoch,
          resolve: () => {
            window.clearTimeout(timeout);
            farmCameraFrameWaiterRef.current = null;
            resolve();
          },
          reject: (error) => {
            window.clearTimeout(timeout);
            farmCameraFrameWaiterRef.current = null;
            reject(error);
          },
        };
      });
      setFarmCameraStreamVersion((version) => version + 1);
      setFarmCameraStreamActive(true);
      await firstFrame;
      if (!mountedRef.current || farmCameraStreamEpochRef.current !== farmStreamEpoch) return false;
      setCameraState('scanning');
      return true;
    } catch (error) {
      if (farmCameraStreamEpochRef.current !== farmStreamEpoch) return false;
      setCameraState('error');
      const message = friendlyError(error);
      setCameraMessage(/frame|stream|camera connected/i.test(message)
        ? 'Camera connected, but no video feed arrived.'
        : message);
      setFarmCameraStreamActive(false);
      return false;
    }
  }, [stopScanner]);

  useEffect(() => {
    if (!user || cameraSource !== 'farm' || !farmGateSettingsReady || farmAutoStartUserRef.current === user.id) return;
    const timer = window.setTimeout(() => {
      if (farmAutoStartUserRef.current === user.id) return;
      farmAutoStartUserRef.current = user.id;
      void startScanner();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [cameraSource, farmGateSettingsReady, startScanner, user?.id]);

  useEffect(() => {
    if (!isAdminRole(role) || cameraState !== 'scanning') return;
    let active = true;
    const refreshDiagnostics = async () => {
      try {
        const status = await getGateDetectorDiagnostics();
        if (active) {
          setDetectorStatus(status);
          setDetectorDiagnosticsError('');
        }
      } catch {
        if (active) setDetectorDiagnosticsError('Hindi ma-refresh ang detector diagnostics.');
      }
    };
    void refreshDiagnostics();
    const timer = window.setInterval(() => { void refreshDiagnostics(); }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [cameraState, role]);

  useEffect(() => {
    if (cameraSource !== 'farm' || !farmCameraStreamActive) return;
    const controller = new AbortController();
    farmCameraStreamControllerRef.current = controller;
    let pendingFrame: Blob | null = null;
    let renderingFrame = false;
    const handleStreamError = (error: unknown) => {
      if (controller.signal.aborted || !mountedRef.current) return;
      const detail = error instanceof Error ? error.message : '';
      const message = /camera offline|sign in muli|hindi naka-enable/i.test(detail)
        ? detail
        : 'Camera connected, pero walang video.';
      farmCameraFrameWaiterRef.current?.reject(new Error(message));
      setCameraMessage(message);
      setCameraState('error');
      setFarmCameraStreamActive(false);
      controller.abort();
    };
    const renderLatestFrame = async () => {
      if (renderingFrame) return;
      renderingFrame = true;
      try {
        while (pendingFrame && !controller.signal.aborted && mountedRef.current) {
          const frame = pendingFrame;
          pendingFrame = null;
          const image = farmCameraImageRef.current;
          if (!image) continue;

          const nextUrl = URL.createObjectURL(frame);
          const previousUrl = farmCameraFrameUrlRef.current;
          try {
            if (typeof image.decode === 'function') {
              image.src = nextUrl;
              await image.decode();
            } else {
              await new Promise<void>((resolve, reject) => {
                const onLoad = () => { cleanup(); resolve(); };
                const onError = () => { cleanup(); reject(new Error('Camera frame could not be decoded.')); };
                const cleanup = () => {
                  image.removeEventListener('load', onLoad);
                  image.removeEventListener('error', onError);
                };
                image.addEventListener('load', onLoad, { once: true });
                image.addEventListener('error', onError, { once: true });
                image.src = nextUrl;
              });
            }
          } catch {
            URL.revokeObjectURL(nextUrl);
            throw new Error('Camera connected, pero walang video.');
          }

          if (controller.signal.aborted || !mountedRef.current || image.naturalWidth < 1 || image.naturalHeight < 1) {
            URL.revokeObjectURL(nextUrl);
            continue;
          }
          farmCameraFrameUrlRef.current = nextUrl;
          if (previousUrl) URL.revokeObjectURL(previousUrl);
          lastFarmCameraFrameAtRef.current = Date.now();
          if (!farmCameraBrowserReadyRef.current) {
            farmCameraBrowserReadyRef.current = true;
            setCameraMessage('');
            setCameraState('scanning');
            const waiter = farmCameraFrameWaiterRef.current;
            if (waiter?.epoch === farmCameraStreamEpochRef.current) waiter.resolve();
          }
        }
      } catch (error) {
        handleStreamError(error);
      } finally {
        renderingFrame = false;
        if (pendingFrame && !controller.signal.aborted && mountedRef.current) void renderLatestFrame();
      }
    };
    void streamFarmCameraFrames(controller.signal, (frame) => {
      // Keep just the newest frame while the browser decodes. This prevents a
      // slow device from displaying a growing queue of old camera images.
      pendingFrame = frame;
      if (!renderingFrame) void renderLatestFrame();
    }).catch(handleStreamError);
    return () => {
      controller.abort();
      pendingFrame = null;
      if (farmCameraStreamControllerRef.current === controller) farmCameraStreamControllerRef.current = null;
      if (farmCameraFrameUrlRef.current) URL.revokeObjectURL(farmCameraFrameUrlRef.current);
      farmCameraFrameUrlRef.current = null;
      farmCameraImageRef.current?.removeAttribute('src');
    };
  }, [cameraSource, farmCameraStreamActive, farmCameraStreamVersion]);

  useEffect(() => {
    if (cameraState !== 'scanning' || cameraSource !== 'farm' || !farmCameraStreamActive) return;
    let disposed = false;
    let checking = false;
    const verifyGateway = async () => {
      if (disposed || checking) return;
      checking = true;
      const active = await isFarmCameraActive();
      checking = false;
      if (disposed) return;
      const browserFrameIsRecent = lastFarmCameraFrameAtRef.current > 0 &&
        Date.now() - lastFarmCameraFrameAtRef.current <= 5_000;
      if (active && browserFrameIsRecent) return;
      setCameraMessage(active
        ? 'Camera connected, pero walang video.'
        : 'Camera offline — Pakicheck ang camera connection.');
      setCameraState('error');
      setFarmCameraStreamActive(false);
    };
    const timer = window.setInterval(() => { void verifyGateway(); }, 5_000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [cameraSource, cameraState, farmCameraStreamActive]);

  useEffect(() => {
    if (cameraState !== 'scanning' || cameraSource !== 'farm' || !farmCameraStreamActive) return;
    const timer = window.setInterval(() => { void refreshFarmCameraStreamTicket().catch(() => undefined); }, 10 * 60_000);
    return () => window.clearInterval(timer);
  }, [cameraSource, cameraState, farmCameraStreamActive]);

  useEffect(() => {
    if (!user || cameraSource !== 'farm' || cameraState !== 'error') return;
    let cancelled = false;
    let retryTimer: number | null = null;
    let retryDelay = 3_000;
    let retryInFlight = false;
    let retryPreview: () => Promise<void> = async () => undefined;
    const scheduleRetry = (delay: number) => {
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => { void retryPreview(); }, delay);
    };
    retryPreview = async () => {
      if (cancelled || retryInFlight) return;
      if (document.visibilityState !== 'visible') {
        scheduleRetry(5_000);
        return;
      }
      retryInFlight = true;
      let connected = false;
      try {
        connected = await startScanner();
      } catch {
        connected = false;
      } finally {
        retryInFlight = false;
      }
      if (cancelled || connected) return;
      retryDelay = Math.min(30_000, retryDelay * 2);
      scheduleRetry(retryDelay);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !retryInFlight) scheduleRetry(0);
    };
    scheduleRetry(retryDelay);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [cameraSource, cameraState, startScanner, user?.id]);

  useEffect(() => {
    if (cameraState !== 'scanning' || detectorState !== 'ready'
      || (cameraSource !== 'farm' && (!isCameraMonitoring || reconciliationWindowComplete))) return;
    let disposed = false;
    const scanFrame = async () => {
      if (disposed || inferenceBusyRef.current || Date.now() < detectionPauseUntilRef.current) return;
      const sourceElement = farmCameraImageRef.current;
      if (!sourceElement) return;
      const frameWidth = sourceElement instanceof HTMLVideoElement ? sourceElement.videoWidth : sourceElement.naturalWidth;
      const frameHeight = sourceElement instanceof HTMLVideoElement ? sourceElement.videoHeight : sourceElement.naturalHeight;
      if (!frameWidth || !frameHeight || (sourceElement instanceof HTMLVideoElement && sourceElement.readyState < HTMLMediaElement.HAVE_CURRENT_DATA)) return;

      inferenceBusyRef.current = true;
      try {
        let canvas = canvasRef.current;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvasRef.current = canvas;
        }
        const scale = Math.min(1, MAX_DETECTION_FRAME_EDGE / frameWidth, MAX_DETECTION_FRAME_EDGE / frameHeight);
        canvas.width = Math.max(1, Math.round(frameWidth * scale));
        canvas.height = Math.max(1, Math.round(frameHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context || !canvas.width || !canvas.height) return;
        context.drawImage(sourceElement, 0, 0, canvas.width, canvas.height);
        let predictions: GatePrediction[];
        let image: { width: number; height: number };
        let at: number;
        if (cameraSource === 'farm') {
          const farmResult = await getFarmCameraCount();
          if (disposed || !mountedRef.current) return;
          if (farmResult.frame_sequence <= lastFarmInferenceSequenceRef.current) return;
          lastFarmInferenceSequenceRef.current = farmResult.frame_sequence;
          const detectedAt = Date.parse(farmResult.detected_at);
          at = Number.isFinite(detectedAt) ? detectedAt : Date.now();
          predictions = farmResult.predictions;
          image = farmResult.image;
        } else {
          const detectionResult = await detectGateLivestock(canvas);
          if (disposed || !mountedRef.current) return;
          predictions = detectionResult.predictions;
          image = detectionResult.image;
          at = Date.now();
        }

        const detections = predictions.map((prediction) => ({
          species: prediction.class,
          confidence: prediction.confidence,
          box: [
            prediction.bbox.x1 / image.width,
            prediction.bbox.y1 / image.height,
            prediction.bbox.x2 / image.width,
            prediction.bbox.y2 / image.height,
          ] as [number, number, number, number],
        }));
        const tracking = trackerRef.current.update(detections, at);
        const sightingSession = sessionRef.current;
        if (sightingSession?.status === 'monitoring' && !cameraTestMode) {
          for (const track of tracking.tracks) {
            if (
              !track.confirmed ||
              track.consecutiveHits < 2 ||
              track.consecutiveMisses !== 0 ||
              track.confidence < 0.55 ||
              at - track.lastSeenAt > MAX_FRAME_AGE_MS
            ) continue;
            const sightingKey = sightingSession.id + ':' + track.id;
            const lastPersistedAt = sightingPersistedAtRef.current.get(sightingKey) ?? 0;
            if (at - lastPersistedAt < 30_000 || sightingSaveInFlightRef.current.has(sightingKey)) continue;
            sightingPersistedAtRef.current.set(sightingKey, at);
            sightingSaveInFlightRef.current.add(sightingKey);
            void recordGateDetectionSighting({
              sessionId: sightingSession.id,
              trackingId: track.id,
              species: track.species,
              confidence: track.confidence,
            }).then((sighting) => {
              if (!mountedRef.current) return;
              setDetectionSightings((current) => [
                sighting,
                ...current.filter((item) => item.id !== sighting.id),
              ].sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime()).slice(0, 250));
              setDetectionHistoryError('');
            }).catch((error) => {
              if (!mountedRef.current) return;
              setDetectionHistoryError('Nakita ang hayop, pero hindi muna na-save ang detection history.');
              console.error('Hindi na-save ang camera detection history.', error);
            }).finally(() => {
              sightingSaveInFlightRef.current.delete(sightingKey);
            });
          }
        }
        transientDetectionFailuresRef.current = 0;
        const nextFrame: LiveFrame = {
          detections,
          tracks: tracking.tracks,
                    at,
          image,
          message: detections.length === 0
            ? tracking.tracks.length > 0
              ? 'Naghihintay ng malinaw na kasunod na kuha; pansamantalang pinananatili ang huling bounding box.'
              : 'Walang kambing o tupa sa live frame.'
            : detections.length > 1
              ? detections.length + ' hayop ang nakikita; magkakahiwalay na sinusubaybayan ang galaw.'
              : 'An animal is visible in the camera frame.',
        };
        frameRef.current = nextFrame;
        setLiveFrame(nextFrame);
        detectionPauseUntilRef.current = 0;

        const soleSheep = detections.length === 1 && detections[0].species === 'sheep';
        if (!soleSheep) {
          activityFramesRef.current = [];
          activityTrackIdRef.current = null;
          if (activityEnabledRef.current) {
            setActivityState(detections.some((detection) => detection.species === 'goat') ? 'unsupported' : 'waiting');
            setActivityMessage(detections.some((detection) => detection.species === 'goat')
              ? 'Sheep lang ang saklaw ng activity model; hindi ito nag-iiskor ng kambing.'
              : 'Naghihintay ng iisang tupa sa camera.');
          }
        } else if (activityEnabledRef.current && !activityBusyRef.current) {
          const sheepTrack = tracking.tracks.find((track) =>
            track.species === 'sheep' && track.consecutiveMisses === 0 && at - track.lastSeenAt <= MAX_FRAME_AGE_MS,
          );
          if (!sheepTrack) {
            activityFramesRef.current = [];
            activityTrackIdRef.current = null;
            setActivityState('waiting');
            setActivityMessage('Naghihintay ng matatag na sheep track.');
          } else {
            if (activityTrackIdRef.current !== sheepTrack.id) {
              activityFramesRef.current = [];
              activityTrackIdRef.current = sheepTrack.id;
            }
            if (at - lastActivityFrameAtRef.current >= 900) {
              lastActivityFrameAtRef.current = at;
              try {
                const sample = await captureGateActivityFrame(canvas, at);
                if (!disposed && mountedRef.current && activityEnabledRef.current) {
                  const samples = [...activityFramesRef.current, sample].slice(-12);
                  activityFramesRef.current = samples;
                  setActivityState(samples.length === 12 ? 'estimating' : 'buffering');
                  setActivityMessage(samples.length === 12
                    ? 'Sinusuri ang 12 sunod-sunod na frame.'
                    : `Kinokolekta ang kilos ng tupa (${samples.length}/12 frame).`);
                  if (samples.length === 12) {
                    const predictionEpoch = activityEpochRef.current;
                    const trackId = sheepTrack.id;
                    activityFramesRef.current = [];
                    activityBusyRef.current = true;
                    void predictGateActivity(samples).then((estimate) => {
                      if (!mountedRef.current || activityEpochRef.current !== predictionEpoch) return;
                      const trackStillVisible = frameRef.current.tracks.some((track) =>
                        track.id === trackId && track.species === 'sheep' && track.consecutiveMisses === 0 &&
                        Date.now() - track.lastSeenAt <= MAX_FRAME_AGE_MS,
                      );
                      if (!trackStillVisible) return;
                      setActivityEstimate({ label: estimate.activity, trackingId: trackId });
                      setActivityState('ready');
                      setActivityMessage('Tinatayang kilos lang; maaaring magkamali ang model.');
                    }).catch(() => {
                      if (!mountedRef.current || activityEpochRef.current !== predictionEpoch) return;
                      setActivityState('waiting');
                      setActivityMessage('Hindi naisagawa ang pagtataya; mag-iipon muli ng frame.');
                    }).finally(() => {
                      if (activityEpochRef.current === predictionEpoch) activityBusyRef.current = false;
                    });
                  }
                }
              } catch {
                activityFramesRef.current = [];
                setActivityState('waiting');
                setActivityMessage('Hindi makuha ang camera frame para sa activity estimate.');
              }
            }
          }
        }
        const browserCrossings = cameraSource === 'farm' ? [] : tracking.crossings;
        const crossingSaves = new Map<string, Promise<{ success: boolean; duplicate: boolean; crossing_id: string | null }>>();
        if (browserCrossings.length) {
          setCrossingTotal((count) => count + browserCrossings.length);
          const activeSession = sessionRef.current;
          if (activeSession?.status === 'monitoring') {
            browserCrossings.forEach((crossing) => {
              const crossingSave = recordGateCameraCrossing({
                sessionId: activeSession.id,
                crossingKey: crypto.randomUUID(),
                trackingId: crossing.trackingId,
                species: crossing.species,
                direction: crossing.direction,
                confidence: crossing.confidence,
                movementObservation: crossing.observation,
              });
              crossingSaves.set(`${crossing.trackingId}:${crossing.direction}`, crossingSave);
              void crossingSave.then(async () => {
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
                  setCameraMessage('Nakita ang pagtawid, pero hindi ito na-save sa history. Suriin ang koneksyon at subukan muli.');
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
          void syncGateLiveTracks(activeSession.id, tracking.tracks.filter((track) => track.consecutiveMisses === 0).map((track) => ({
            trackingId: track.id,
            species: track.species,
            confidence: track.confidence,
          }))).catch(() => {
            if (mountedRef.current) setCameraMessage('The live camera is connected, but the current camera status could not be refreshed.');
          }).finally(() => {
            liveSyncBusyRef.current = false;
          });
        }
        setDetectorState('ready');
      } catch (error) {
        if (!disposed && mountedRef.current) {
          if (error instanceof GateDetectionRequestError && error.status === 429) {
            const pauseMs = Math.max(DETECTION_INTERVAL_MS, error.retryAfterMs || 60_000);
            detectionPauseUntilRef.current = Date.now() + pauseMs;
          const pausedFrame: LiveFrame = {
            ...frameRef.current,
                        // Keep the original frame time so stale boxes expire naturally and
            // cannot be mistaken for a current crossing during the cooldown.
            message: `Naghihintay ang detector ng ${Math.ceil(pauseMs / 1_000)} segundo bago magpatuloy. Pinananatili muna ang huling mga kahon.`,
          };
            frameRef.current = pausedFrame;
            setLiveFrame(pausedFrame);
            setDetectorState('ready');
            return;
          }

        const retryable = !(error instanceof GateDetectionRequestError) || error.status === 408 || error.status >= 500;
        if (retryable) {
          transientDetectionFailuresRef.current += 1;
          const retryMs = Math.min(5_000, 1_000 * 2 ** Math.min(transientDetectionFailuresRef.current - 1, 2));
          detectionPauseUntilRef.current = Date.now() + retryMs;
          const retryFrame: LiveFrame = {
            ...frameRef.current,
                        message: `Pansamantalang mabagal ang detector; susubukan muli pagkalipas ng ${Math.ceil(retryMs / 1_000)} segundo.`,
          };
          frameRef.current = retryFrame;
          setLiveFrame(retryFrame);
          setDetectorState('ready');
          return;
        }

          setDetectorState('error');
        const unavailableFrame: LiveFrame = { ...frameRef.current, message: friendlyError(error) };
          frameRef.current = unavailableFrame;
          setLiveFrame(unavailableFrame);
        }
      } finally {
        inferenceBusyRef.current = false;
      }
    };
    let scanTimer: number | null = null;
    const scanLoop = async () => {
      const startedAt = performance.now();
      await scanFrame();
      if (disposed) return;
      const elapsed = performance.now() - startedAt;
      const pauseRemaining = Math.max(0, detectionPauseUntilRef.current - Date.now());
      scanTimer = window.setTimeout(scanLoop, pauseRemaining || Math.max(50, DETECTION_INTERVAL_MS - elapsed));
    };
    void scanLoop();
    return () => {
      disposed = true;
      if (scanTimer !== null) window.clearTimeout(scanTimer);
    };
  }, [cameraSource, cameraState, cameraTestMode, detectorState, farmAnimals, isCameraMonitoring, reconciliationWindowComplete, user?.id]);

  const startSession = useCallback(async () => {
    if (cameraSource === 'farm') {
      setPageError('Ang CCTV sa bukid ay para sa live count at pagsubaybay ng galaw. Para iugnay ang hayop sa indibidwal na profile, gamitin ang hiwalay na device-camera scan.');
      return;
    }
    if (!user) return;
    if (!isSupabaseAuthUserId(user.id)) {
      setPageError('Hindi makakonekta ang account sa tala ng bukid. Mag-sign in muli o humingi ng tulong sa tagapangasiwa.');
      return;
    }
    if (expectedAnimals.length === 0) {
      setPageError('Wala pang kambing o tupa sa talaan. Magdagdag muna ng alaga bago buksan ang camera.');
      return;
    }
    setPageLoading(true);
    setPageError('');
    setCameraTestMode(false);
    let cameraStarted = false;
    try {
      cameraStarted = await startScanner();
      if (!cameraStarted) return;
      const gate = await ensureMainGate(user.id);
      let created: GateSession;
      let resumedExistingSession = false;
      try {
        created = await startGateSession(
          gate.id,
          expectedAnimals.map((animal) => animal.id),
          windowMinutes,
          0.55,
          cameraOrientation,
        );
      } catch (startError) {
        const existing = await getActiveGateSession(user.id).catch(() => null);
        if (!existing) throw startError;
        created = existing;
        resumedExistingSession = true;
      }
      const activeFlow = created.entry_flow === 'bottom-to-top' ? 'bottom-to-top' : 'top-to-bottom';
      configureCameraFlow(activeFlow);
      sessionRef.current = created;
      setSession(created);
      setEvents([]);
      setCameraCrossings([]);
      setDetectionSightings([]);
      setDetectionHistoryError('');
      sightingPersistedAtRef.current.clear();
      sightingSaveInFlightRef.current.clear();
      setCameraMetrics(null);
      setAlerts([]);
      setSessionSummary(null);
      trackerRef.current.reset();
      frameRef.current = { detections: [], tracks: [], at: 0, message: 'Inihahanda ang camera.' };
      setLiveFrame(frameRef.current);
      setCrossingTotal(0);
      lastLiveSyncAtRef.current = 0;
      seenAlertIdsRef.current.clear();
      soundReadyRef.current = true;
      await refreshSessionData(created.id);
      toast(resumedExistingSession ? 'Bumalik sa aktibong Smart Gate session.' : 'Nagsimula ang Smart Gate session.', 'success');
    } catch (error) {
      if (cameraStarted && sessionRef.current?.status !== 'monitoring') {
        // Keep the live preview and detector available if saving the gate session
        // fails. In test mode no gate movement is recorded.
        setCameraTestMode(true);
        setCameraMessage('Aktibo ang live preview at detection, pero hindi nasimulan ang gate session. Walang galaw na itatala.');
      }
      setPageError(friendlyError(error));
    } finally {
      setPageLoading(false);
    }
  }, [cameraOrientation, cameraSource, configureCameraFlow, expectedAnimals, refreshSessionData, startScanner, stopScanner, toast, user, windowMinutes]);

  const startCameraTest = useCallback(async () => {
    setPageError('');
    setCameraTestMode(true);
    const started = await startScanner();
    if (!started) setCameraTestMode(false);
  }, [startScanner]);

  const stopCameraTest = useCallback(async () => {
    setCameraTestMode(false);
    await stopScanner();
  }, [stopScanner]);

  const handleStartFarmCount = useCallback(async () => {
    if (!user || !canEditFarmGateSettings || farmCountingOverview?.active_session || farmCountingSaving) return;
    if (!window.confirm(`Magsimula ng bagong overnight count na tatagal ng ${farmCountingPeriodHours} oras? Kukuhanin ang inaasahang bilang mula sa kasalukuyang aktibong hayop sa database.`)) return;
    setFarmCountingSaving(true);
    setFarmCountingError('');
    try {
      const overview = await startFarmCountingSession(farmCountingPeriodHours);
      setFarmCountingOverview(overview);
      setSelectedFarmSessionId(overview.active_session?.id ?? overview.selected_session_id ?? '');
      setShowFarmEndCountConfirm(false);
      toast(`Nagsimula ang overnight count. Magpapatuloy ito nang ${farmCountingPeriodHours} oras.`, 'success');
    } catch (error) {
      setFarmCountingError(error instanceof Error ? error.message : 'Hindi nasimulan ang counting session.');
    } finally {
      setFarmCountingSaving(false);
    }
  }, [canEditFarmGateSettings, farmCountingOverview?.active_session, farmCountingPeriodHours, farmCountingSaving, toast, user]);

  const handleEndFarmCount = useCallback(async () => {
    const active = farmCountingOverview?.active_session;
    if (!user || !canEditFarmGateSettings || !active || farmCountingSaving) return;
    setFarmCountingSaving(true);
    setFarmCountingError('');
    try {
      const overview = await cancelFarmCountingSession(active.id);
      setFarmCountingOverview(overview);
      setSelectedFarmSessionId(active.id);
      setShowFarmEndCountConfirm(false);
      toast('Nakansela ang overnight count. Nasa history pa rin ang record at walang missing alert na ginawa.', 'warning');
    } catch (error) {
      setFarmCountingError(error instanceof Error ? error.message : 'Hindi na-save ang pagtatapos ng bilang.');
    } finally {
      setFarmCountingSaving(false);
    }
  }, [canEditFarmGateSettings, farmCountingOverview?.active_session, farmCountingSaving, toast, user]);

  const onFinishSession = useCallback(async () => {
    if (!session) return;
    setFinishing(true);
    setPageError('');
    try {
      await stopScanner();
      const result = await finishGateSession(session.id);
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
      const cancelledSession = { ...session, status: 'cancelled' as const, ended_at: new Date().toISOString() };
      sessionRef.current = cancelledSession;
      setSession(cancelledSession);
      setConfirmCancel(false);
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

  const recordingControl = cameraState === 'scanning' || recordingError ? (
    <div className="gate-recording-controls">
      {cameraState === 'scanning' && (
        <Button
          variant={isRecording ? 'danger' : 'outline'}
          size="lg"
          fullWidth
          onClick={isRecording ? stopVideoRecording : startVideoRecording}
          leftIcon={isRecording ? <Download size={17} /> : <Video size={17} />}
          aria-label={isRecording ? 'Itigil at i-save ang video recording' : 'I-record ang live video'}
        >
          {isRecording ? 'Itigil at i-save ang video' : 'I-record ang live video'}
        </Button>
      )}
      {isRecording && (
        <span className="gate-recording-status" role="status" aria-live="polite">
          <Circle size={11} fill="currentColor" /> REC · {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:{String(recordingSeconds % 60).padStart(2, '0')}
        </span>
      )}
      {recordingError && <span className="gate-recording-error" role="alert">{recordingError}</span>}
      {cameraState === 'scanning' && <small>Video feed lang ang mare-record (walang detection overlay) at ida-download sa device mo. Hindi ito ina-upload sa ALPASFARM.</small>}
    </div>
  ) : null;

  const activeFarmCountingSession = farmCountingOverview?.active_session ?? null;
  const selectedFarmCountingSession = farmCountingOverview?.sessions.find((session) => session.id === selectedFarmSessionId)
    ?? activeFarmCountingSession
    ?? farmCountingOverview?.sessions[0]
    ?? null;
  const selectedFarmCountingEndAt = selectedFarmCountingSession?.status === 'ONGOING'
    ? selectedFarmCountingSession.period_ends_at
    : selectedFarmCountingSession?.ended_at ?? selectedFarmCountingSession?.period_ends_at ?? null;
  const activeFarmAnimalTotal = getActiveAnimals(farmAnimals)
    .filter((animal) => ['goat', 'sheep'].includes(animal.species.toLowerCase())).length;
  const currentFrameDetectionFresh = Boolean(
    farmRuntimeStatus?.detection_online && liveFrame.image && clockNow - liveFrame.at <= TRACK_BOX_RETENTION_MS,
  );
  const currentAnimalsInFrame = currentFrameDetectionFresh ? liveFrame.detections.length : null;

  {
    const cameraIsLive = cameraState === 'scanning';
    const cameraPreviewStatus = cameraIsLive
      ? 'LIVE'
      : cameraState === 'starting' || (cameraState === 'error' && farmCameraServerActive)
        ? 'RECONNECTING LIVE PREVIEW'
        : 'CAMERA OFFLINE';
    return (
      <main className="livestock-gate-page gate-farmer-page gate-cctv-count-page">
        <header className="gate-page-heading gate-farmer-heading">
          <div className="gate-farmer-heading-copy">
            <span className="gate-farmer-eyebrow"><Camera size={14} /> CAMERA SA BUKID</span>
            <h1>Camera sa Pasukan</h1>
            <p>Live camera monitoring and total entry counting.</p>
          </div>
          <div className="gate-farmer-status-group">
            <span className={'gate-farmer-status ' + (farmRuntimeStatus?.camera_discovery_state === 'found' ? 'is-good' : farmRuntimeStatus?.camera_discovery_state === 'not_found' ? 'is-bad' : '')} role="status" aria-live="polite">
              <span className="gate-session-dot" />
              Camera Discovery {farmRuntimeStatus?.camera_discovery_state.replace('_', ' ').toUpperCase() ?? 'CHECKING'}
            </span>
            <span className={'gate-farmer-status ' + (farmGatewayOnline === true ? 'is-good' : farmGatewayOnline === false ? 'is-bad' : '')} role="status" aria-live="polite">
              <span className="gate-session-dot" />
              Gateway {farmGatewayOnline === null ? 'CHECKING' : farmGatewayOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
            <span className={'gate-farmer-status ' + (farmRuntimeStatus?.detection_online ? 'is-good' : farmRuntimeStatus?.detection_state === 'error' ? 'is-bad' : '')} role="status" aria-live="polite">
              <span className="gate-session-dot" />
              Detection {farmRuntimeStatus?.detection_state.toUpperCase() ?? 'CHECKING'}
            </span>
          </div>
        </header>

        {pageError && <div className="gate-farmer-error" role="alert">{pageError}</div>}
        {farmCountingError && <div className="gate-farmer-error" role="alert">{farmCountingError}</div>}

        <section className="gate-cctv-workspace" aria-label="Live CCTV at bilang ng mga hayop">
          <Card className="gate-farmer-camera-section gate-cctv-camera-panel">
            <div className="gate-farmer-camera-heading">
              <div>
                <span className="gate-cctv-camera-label"><Camera size={14} /> CAMERA SA PASUKAN</span>
                <h2>Camera ng bukid</h2>
                <p>Live view ng daanan papasok at palabas ng kulungan.</p>
              </div>
              <span className={'gate-cctv-live-state ' + (cameraIsLive ? 'is-live' : cameraState === 'error' ? 'is-error' : '')} role="status" aria-live="polite">
                <span />{cameraPreviewStatus}
              </span>
            </div>
            <div className="gate-video-frame gate-farmer-video-frame" ref={cameraFrameRef}>
              <div className={cameraState === 'off' || cameraState === 'error' ? 'gate-video-hidden' : 'gate-video-mounted'}>
                {farmCameraStreamActive && (
                  <img
                    ref={farmCameraImageRef}
                    className="gate-farm-camera-stream"
                    alt="Live CCTV feed sa bukid"
                    onLoad={(event) => {
                      const { naturalWidth, naturalHeight } = event.currentTarget;
                      if (naturalWidth && naturalHeight) {
                        setFarmCameraStreamSize((current) => current.width === naturalWidth && current.height === naturalHeight
                          ? current
                          : { width: naturalWidth, height: naturalHeight });
                      }
                    }}
                  />
                )}
              </div>
              {cameraState === 'starting' && (
                <div className="gate-camera-placeholder is-loading" role="status" aria-live="polite">
                  <LoaderCircle size={34} className="gate-camera-loading-icon" />
                  <strong>Binubuksan ang CCTV…</strong>
                  <span>Hinihintay ang unang video frame.</span>
                </div>
              )}
              {cameraState !== 'scanning' && cameraState !== 'starting' && (
                <div className="gate-camera-placeholder">
                  {cameraState === 'error' ? <CameraOff size={36} /> : <Camera size={36} />}
                  <strong>{cameraPreviewStatus === 'CAMERA OFFLINE' ? 'Camera Offline' : 'Reconnecting live preview…'}</strong>
                  <span>{cameraMessage || (farmCameraLastConnectedAt
                    ? `Last connected: ${new Date(farmCameraLastConnectedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}`
                    : 'Hinihintay ang tunay na video mula sa Tapo camera.')}</span>
                </div>
              )}
              {cameraIsLive && detectionOverlayStyle.display !== 'none' && (
                <div className="gate-detection-overlay farm-gate-detection-overlay" style={detectionOverlayStyle}>
                  {(liveFrame.image && clockNow - liveFrame.at <= 5_000
                    ? liveFrame.detections
                    : []).map((detection, index) => {
                    const track = matchDetectionToTrack(detection.box, detection.species, liveFrame.tracks);
                    const anomalyLabel = track?.movementAnomaly === 'repeated_stop_start'
                      ? 'Pahinto-hinto'
                      : track?.movementAnomaly === 'repeated_direction_change'
                        ? 'Pabalik-balik'
                        : '';
                    const movementLabel = !track ? 'Nakita' : anomalyLabel || (track.movement === 'stopped'
                      ? 'Huminto'
                      : track.movement === 'slow' ? 'Mabagal' : 'Gumagalaw');
                    return (
                      <div
                        className="gate-farm-detection-box"
                        key={`${track?.id ?? 'animal'}:${index}`}
                        title={movementLabel}
                        style={{
                          left: `${detection.box[0] * 100}%`,
                          top: `${detection.box[1] * 100}%`,
                          width: `${(detection.box[2] - detection.box[0]) * 100}%`,
                          height: `${(detection.box[3] - detection.box[1]) * 100}%`,
                        }}
                      >
                        <strong>{movementLabel}</strong>
                      </div>
                    );
                  })}
                  <div className="gate-count-line" aria-hidden="true" style={{ top: `${farmGateLineY * 100}%` }}><span /></div>
                  <div className="gate-count-side-label is-inside at-bottom">KULUNGAN / INSIDE</div>
                  <div className="gate-count-side-label is-outside at-top">LABAS / OUTSIDE</div>
                </div>
              )}
              {cameraIsLive && (
                <div className="gate-camera-overlay gate-farmer-camera-overlay" aria-live="polite">
                  <span><span className="gate-live-dot" /> LIVE</span>
                </div>
              )}
            </div>
            <div className="gate-count-controls">
              <div className="gate-count-readonly-field">
                <span>Counting line position</span>
                <strong>{farmGateSettingsReady ? `${Math.round(farmGateLineY * 100)}% down` : '—'}</strong>
                <small>Configured in Counting Settings</small>
              </div>
              <div className="gate-count-readonly-field">
                <span>Direksyon ng pasok</span>
                <strong>Pababa = Pumasok</strong>
                <small>OUTSIDE → INSIDE</small>
              </div>
              <div className="gate-count-readonly-field">
                <span>Hayop sa frame</span>
                <strong>{currentAnimalsInFrame ?? '—'}</strong>
                <small>{farmRuntimeStatus?.detection_online ? 'Aktuwal na resulta ng camera detection' : 'Hindi pa kumpirmado ang detection'}</small>
              </div>
              <div className="gate-count-readonly-field">
                <span>Counting engine</span>
                <strong>{farmRuntimeStatus?.counting_state.toUpperCase() ?? 'CHECKING'}</strong>
                <small>{farmRuntimeStatus?.counting_online ? 'Actively monitoring the shelter' : farmRuntimeStatus?.counting_state === 'initializing' ? 'Checking animals already inside' : 'Waiting for a fresh counting update'}</small>
              </div>
              <span className={'gate-count-settings-status' + (farmGateSettingsError ? ' is-error' : '')} aria-live="polite">
                {farmGateSettingsError
                  ? farmGateSettingsError
                  : `Counting configuration: ${!farmGateSettingsReady || farmGatewayOnline === null
                    ? 'Checking'
                    : farmGatewayOnline === false
                      ? 'Saved'
                      : farmGateSettingsRevision === 0 || farmGateGatewayAcknowledged ? 'Active' : 'Applying'} · Gateway: ${farmGatewayOnline === null ? 'Checking' : farmGatewayOnline ? 'Online' : 'Offline'}`}
              </span>
            </div>
            <div className="gate-cctv-mode-note">
              <span className="gate-cctv-mode-icon"><ShieldCheck size={17} /></span>
              <div><strong>Counting line: {activeFarmCountingSession ? 'Active' : 'Ready'}</strong><span>Configured counting line is used by the camera gateway. Isang return ang binibilang kapag nasubaybayan ang hayop mula LABAS papasok sa KULUNGAN.</span></div>
            </div>
          </Card>

          <Card className="gate-cctv-summary-panel gate-counting-session-panel">
            <div className="gate-cctv-summary-heading">
              <span className="gate-cctv-summary-icon"><Activity size={18} /></span>
              <div><span>COUNTING SESSION</span><h2>Returned / Expected</h2></div>
            </div>
            <div className={'gate-count-session-status is-' + (selectedFarmCountingSession?.status.toLowerCase() ?? 'ready')} role="status" aria-live="polite">
              <span className="gate-session-dot" />
              {selectedFarmCountingSession?.status === 'ONGOING' && farmGatewayOnline === false
                ? 'GATEWAY OFFLINE'
                : selectedFarmCountingSession?.status ?? 'READY'}
              {selectedFarmCountingSession && <time dateTime={selectedFarmCountingSession.started_at}>
                {new Date(selectedFarmCountingSession.started_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
                {selectedFarmCountingEndAt ? ` – ${new Date(selectedFarmCountingEndAt).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })}` : ''}
              </time>}
            </div>

            {selectedFarmCountingSession ? (
              <>
                <div className="gate-counting-total">
                  <span>Returned / Expected</span>
                  <strong>
                    {selectedFarmCountingSession.initial_occupancy_completed_at
                      ? `${selectedFarmCountingSession.inside_total} / ${selectedFarmCountingSession.required_total}`
                      : `— / ${selectedFarmCountingSession.required_total}`}
                  </strong>
                  <small>{selectedFarmCountingSession.initial_occupancy_completed_at
                    ? `${selectedFarmCountingSession.missing_total} remaining`
                    : 'Checking animals already inside the shelter…'}</small>
                </div>
                {selectedFarmCountingSession.status === 'ONGOING' && selectedFarmCountingSession.missing_total === 0 && (
                  <div className="gate-counting-note" role="status">
                    Expected number reached. Monitoring continues until the end of the counting period.
                  </div>
                )}
                {selectedFarmCountingSession.status === 'COMPLETE' && (
                  <div className="gate-counting-note is-success" role="status">
                    The counting period is complete.
                  </div>
                )}
                {selectedFarmCountingSession.status === 'MISSING' && (
                  <div className="gate-counting-note is-warning" role="alert">
                    Some expected animals were not recorded entering during this counting period.
                  </div>
                )}
                {selectedFarmCountingSession.status === 'INCOMPLETE' && (
                  <div className="gate-counting-note is-warning" role="alert">
                    The initial camera occupancy scan did not finish. The final animal count needs a manual shelter check.
                  </div>
                )}
                {selectedFarmCountingSession.camera_incomplete && (
                  <div className="gate-counting-note is-warning" role="alert">
                    May camera interruption; maaaring hindi kumpleto ang bilang. Beripikahin ang mga hayop sa kulungan bago mag-aksyon.
                    {farmCountingOverview?.outages.length ? (
                      <ul>{farmCountingOverview.outages.map((outage) => (
                        <li key={outage.id}>
                          {new Date(outage.started_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
                          {' – '}{outage.ended_at
                            ? new Date(outage.ended_at).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })
                            : 'Hindi pa nakakabalik'}
                        </li>
                      ))}</ul>
                    ) : null}
                  </div>
                )}
                {activeFarmCountingSession && cameraState === 'error' && !selectedFarmCountingSession.camera_incomplete && (
                  <div className="gate-counting-note is-warning" role="alert">
                    Camera offline. Return counting may be incomplete. The system will not mark animals missing until the counting period ends.
                  </div>
                )}
                {activeFarmCountingSession && farmGatewayOnline === false && (
                  <div className="gate-counting-note is-warning" role="alert">
                    Gateway offline. Detection and counting are paused until the gateway reconnects. The nightly record remains saved; no missing alert is created before the scheduled end.
                    {farmGatewayLastSeenAt ? ` Last heartbeat: ${new Date(farmGatewayLastSeenAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}.` : ''}
                  </div>
                )}
              </>
            ) : (
              <div className="gate-counting-empty">
                <strong>{farmCountingLoading ? 'Loading counting session…' : 'Walang aktibong bilang'}</strong>
                <span>No counting session is selected. Start a session to record animal entries.</span>
              </div>
            )}

            <div className="gate-farmer-camera-actions gate-counting-actions">
              {activeFarmCountingSession ? (
                <Button variant="outline" size="lg" fullWidth onClick={() => setShowFarmEndCountConfirm(true)} disabled={!canEditFarmGateSettings || farmCountingSaving} leftIcon={<Pause size={17} />}>
                  Cancel Night Count
                </Button>
              ) : (
                <>
                  <label className="gate-counting-period-select">
                    <span>Counting period</span>
                    <select value={farmCountingPeriodHours} onChange={(event) => setFarmCountingPeriodHours(Number(event.target.value))} disabled={farmCountingSaving}>
                      {[6, 8, 10, 12, 14, 16, 18].map((hours) => <option key={hours} value={hours}>{hours} hours</option>)}
                    </select>
                  </label>
                  <Button size="lg" fullWidth onClick={() => { void handleStartFarmCount(); }} loading={farmCountingSaving} disabled={!canEditFarmGateSettings || activeFarmAnimalTotal === 0} leftIcon={<Play size={17} />}>
                    Magsimula ng Bagong Bilangan
                  </Button>
                </>
              )}
              {cameraIsLive ? (
                <Button variant="secondary" size="lg" fullWidth onClick={() => { void stopCameraTest(); }} leftIcon={<Pause size={17} />}>
                  Close CCTV
                </Button>
              ) : cameraState === 'error' ? (
                <Button variant="outline" size="lg" fullWidth onClick={() => { void startScanner(); }} disabled={!user} leftIcon={<RefreshCw size={17} />}>
                  Retry camera connection
                </Button>
              ) : <small>Camera preview starts automatically when this page opens.</small>}
            </div>

            <div className="gate-counting-history">
              <strong>Counting History</strong>
              {farmCountingOverview?.sessions.length ? (
                <ul>{farmCountingOverview.sessions.slice(0, 8).map((session) => (
                  <li key={session.id}>
                    <button type="button" className={session.id === selectedFarmCountingSession?.id ? 'is-selected' : ''} onClick={() => setSelectedFarmSessionId(session.id)}>
                      <span>{new Date(session.started_at).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' })} · {session.status}</span>
                      <strong>Inside / Expected: {session.initial_occupancy_completed_at ? `${session.inside_total} / ${session.required_total}` : `— / ${session.required_total}`}</strong>
                      <small>{session.status === 'ONGOING' ? 'In progress'
                        : session.status === 'MISSING' ? 'Some expected animals were not recorded'
                          : session.status === 'COMPLETE' ? 'Counting period complete'
                            : session.status === 'INCOMPLETE' ? 'Initial occupancy scan not completed' : 'Count cancelled early'}
                        {session.camera_incomplete ? ' · camera interruption' : ''}
                        {' · '}{new Date(session.started_at).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila' })}
                        {(session.status === 'ONGOING' ? session.period_ends_at : session.ended_at ?? session.period_ends_at) ? ` – ${new Date((session.status === 'ONGOING' ? session.period_ends_at : session.ended_at ?? session.period_ends_at)!).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila' })}` : ''}</small>
                    </button>
                  </li>
                ))}</ul>
              ) : <small>Wala pang na-save na counting session.</small>}
            </div>

            {farmCountingOverview?.alerts.length ? (
              <div className="gate-counting-alerts" aria-label="Counting alerts">
                <strong>Alerts</strong>
                <ul>{farmCountingOverview.alerts.slice(0, 3).map((alert) => (
                  <li key={alert.id}><span>Counting alert</span><time>{new Date(alert.created_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</time></li>
                ))}</ul>
              </div>
            ) : null}
          </Card>
        </section>

        {showFarmEndCountConfirm && activeFarmCountingSession && (
          <div className="gate-counting-dialog-backdrop">
            <section className="gate-counting-dialog" role="dialog" aria-modal="true" aria-labelledby="gate-count-end-title">
              <h2 id="gate-count-end-title">Cancel overnight count?</h2>
              <p>Matitigil ang live nightly count at mase-save ang record bilang CANCELLED. Hindi ito gagawa ng missing-animal alert.</p>
              <p>Animals inside: {activeFarmCountingSession.initial_occupancy_completed_at ? activeFarmCountingSession.inside_total : 'Checking…'}. Scheduled to end: {activeFarmCountingSession.period_ends_at ? new Date(activeFarmCountingSession.period_ends_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' }) : '—'}.</p>
              <div>
                <Button variant="outline" onClick={() => setShowFarmEndCountConfirm(false)}>Continue Counting</Button>
                <Button onClick={() => { void handleEndFarmCount(); }} loading={farmCountingSaving}>Cancel Count</Button>
              </div>
            </section>
          </div>
        )}

        {farmCompletionPopup && (
          <div className="gate-counting-dialog-backdrop">
            <section className="gate-counting-dialog" role="dialog" aria-modal="true" aria-labelledby="gate-count-complete-title">
              <CheckCircle2 size={34} aria-hidden="true" />
              <h2 id="gate-count-complete-title">Complete na ang bilang.</h2>
              <p>Final animals inside: {farmCompletionPopup.final_inside_total ?? farmCompletionPopup.inside_total} / {farmCompletionPopup.required_total}.</p>
              <p>Started: {new Date(farmCompletionPopup.started_at).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila' })}<br />Completed: {farmCompletionPopup.completed_at ? new Date(farmCompletionPopup.completed_at).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila' }) : '—'}</p>
              <Button onClick={() => setFarmCompletionPopup(null)}>Close</Button>
            </section>
          </div>
        )}
      </main>
    );
  }


}
