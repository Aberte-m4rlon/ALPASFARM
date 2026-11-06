import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyApiCors } from '../_lib/cors';
import {
  activeCameraFrame,
  authenticateCameraOwner,
  getCameraGatewayState,
  loadCameraGatewayLastSeenAt,
  loadCameraGatewayRuntimeStatus,
  loadCameraLastConnectedAt,
  markCameraGatewayOffline,
  saveCameraOfflineNotification,
  setCameraCorsHeaders,
} from '../_lib/cameraGateway';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyApiCors(req, res);
  setCameraCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'GET') { res.status(405).json({ error: 'Method not allowed.' }); return; }
  const userId = await authenticateCameraOwner(req, res);
  if (!userId) return;
  try {
    const state = getCameraGatewayState();
    const connected = Boolean(activeCameraFrame());
    const lastFrameAt = connected && state.receivedAt
      ? new Date(state.receivedAt).toISOString()
      : await loadCameraLastConnectedAt(userId);
    const gatewayLastSeenAt = await loadCameraGatewayLastSeenAt(userId);
    const runtime = await loadCameraGatewayRuntimeStatus(userId);
    const now = Date.now();
    const timestampIsFresh = (timestamp: string | null | undefined, maxAgeMs: number) =>
      Boolean(timestamp && Number.isFinite(Date.parse(timestamp)) && now - Date.parse(timestamp) <= maxAgeMs);
    const detectionOnline = Boolean(
      gatewayLastSeenAt && timestampIsFresh(gatewayLastSeenAt, 60_000)
      && runtime?.detection_state === 'running'
      && timestampIsFresh(runtime.detection_last_seen_at, 45_000),
    );
    const countingOnline = Boolean(
      detectionOnline && runtime?.counting_state === 'monitoring'
      && timestampIsFresh(runtime.counting_last_update_at, 45_000),
    );
    const cameraRuntimeOnline = Boolean(
      gatewayLastSeenAt && timestampIsFresh(gatewayLastSeenAt, 60_000)
      && runtime?.camera_state === 'connected'
      && timestampIsFresh(runtime.last_frame_received_at, 45_000),
    );
    const gatewayOnline = Boolean(gatewayLastSeenAt && timestampIsFresh(gatewayLastSeenAt, 60_000));
    if (!connected && lastFrameAt && Date.now() - Date.parse(lastFrameAt) > 60_000) {
      await markCameraGatewayOffline(userId).catch((error) => {
        console.warn('Could not record camera interruption for the overnight count.', error);
      });
      await saveCameraOfflineNotification(userId, lastFrameAt);
    }
    res.status(200).json({
      active: connected,
      camera_reachable: connected,
      stream_connected: connected,
      frames_received: state.sequence,
      last_frame_at: lastFrameAt,
      gateway_online: gatewayOnline,
      gateway_last_seen_at: gatewayLastSeenAt,
      camera_state: cameraRuntimeOnline ? 'connected' : gatewayOnline && runtime?.camera_state === 'reconnecting' ? 'reconnecting' : 'offline',
      camera_discovery_state: gatewayOnline ? runtime?.camera_discovery_state ?? 'unknown' : 'unknown',
      detection_state: detectionOnline ? 'running'
        : runtime?.detection_state === 'error' ? 'error'
          : gatewayOnline && runtime?.detection_state === 'starting' ? 'starting'
            : gatewayOnline ? 'stale' : 'offline',
      counting_state: countingOnline ? 'monitoring'
        : runtime?.counting_state === 'error' ? 'error'
          : gatewayOnline && runtime?.counting_state === 'initializing' ? 'initializing'
            : gatewayOnline ? 'stale' : 'offline',
      api_sync_state: runtime?.api_sync_state ?? 'unknown',
      detection_online: detectionOnline,
      counting_online: countingOnline,
      detection_last_seen_at: runtime?.detection_last_seen_at ?? null,
      counting_last_update_at: runtime?.counting_last_update_at ?? null,
    });
  } catch (error) {
    console.error('Could not load the persisted camera connection time.', error);
    res.status(503).json({ error: 'Hindi makuha ang huling koneksyon ng camera.' });
  }
}
