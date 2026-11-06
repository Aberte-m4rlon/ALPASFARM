import type { VercelRequest, VercelResponse } from '@vercel/node';
import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { applyApiCors } from '../../_lib/cors';
import {
  cameraGatewayConfigured,
  persistCameraGatewayRuntimeStatus,
  persistCameraServiceHeartbeat,
  setCameraCorsHeaders,
  type CameraGatewayRuntimeStatus,
} from '../../_lib/cameraGateway';

function tokenMatches(candidate: string | undefined, expected: string): boolean {
  if (!candidate || candidate.length > 512) return false;
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

const ALLOWED_RUNTIME_FIELDS = new Set([
  'camera_state', 'detection_state', 'counting_state', 'api_sync_state',
  'last_frame_received_at', 'detection_last_seen_at', 'counting_last_update_at',
  'detected_animal_count', 'inside_track_count', 'outside_track_count', 'new_entry_count',
  'initial_occupancy_count', 'camera_discovery_state', 'camera_mac', 'current_camera_ip',
  'camera_last_discovered_at',
]);

function parseTimestamp(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return undefined;
  const time = Date.parse(value);
  if (time > Date.now() + 60_000) return undefined;
  return new Date(time).toISOString();
}

function normalizeCameraMac(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[0-9a-fA-F:-]+$/.test(value)) return null;
  const normalized = value.replace(/[:-]/g, '').toUpperCase();
  return /^[0-9A-F]{12}$/.test(normalized) ? normalized : null;
}

function isPrivateIpv4(value: unknown): value is string {
  if (typeof value !== 'string' || isIP(value) !== 4) return false;
  const [first, second] = value.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

function parseRuntimeStatus(value: unknown): CameraGatewayRuntimeStatus | null | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length === 0) return null;
  if (Object.keys(input).some((key) => !ALLOWED_RUNTIME_FIELDS.has(key))) return undefined;
  const enums = {
    camera_state: ['connected', 'reconnecting', 'offline', 'unknown'],
    detection_state: ['running', 'starting', 'error', 'stale', 'offline'],
    counting_state: ['monitoring', 'initializing', 'waiting', 'error', 'stale', 'offline'],
    api_sync_state: ['connected', 'degraded', 'unknown'],
  } as const;
  for (const [key, values] of Object.entries(enums)) {
    if (!values.includes(input[key] as never)) return undefined;
  }
  const timestamps = {
    last_frame_received_at: parseTimestamp(input.last_frame_received_at),
    detection_last_seen_at: parseTimestamp(input.detection_last_seen_at),
    counting_last_update_at: parseTimestamp(input.counting_last_update_at),
  };
  if (Object.values(timestamps).some((item) => item === undefined)) return undefined;
  const counts = ['inside_track_count', 'outside_track_count', 'new_entry_count'] as const;
  for (const key of counts) {
    if (!Number.isSafeInteger(input[key]) || (input[key] as number) < 0 || (input[key] as number) > 200) return undefined;
  }
  if (!(input.detected_animal_count === null
    || (Number.isSafeInteger(input.detected_animal_count) && (input.detected_animal_count as number) >= 0 && (input.detected_animal_count as number) <= 50))
    || !(input.initial_occupancy_count === null
      || (Number.isSafeInteger(input.initial_occupancy_count) && (input.initial_occupancy_count as number) >= 0 && (input.initial_occupancy_count as number) <= 200))) return undefined;
  const hasDiscoveryStatus = [
    'camera_discovery_state', 'camera_mac', 'current_camera_ip', 'camera_last_discovered_at',
  ].some((key) => Object.prototype.hasOwnProperty.call(input, key));
  let discoveryFields: Pick<CameraGatewayRuntimeStatus,
    'camera_discovery_state' | 'camera_mac' | 'current_camera_ip' | 'camera_last_discovered_at'> | undefined;
  if (hasDiscoveryStatus) {
    const states = ['discovering', 'found', 'not_found', 'unknown'] as const;
    const normalizedMac = normalizeCameraMac(input.camera_mac);
    const expectedMac = normalizeCameraMac(process.env.CAMERA_MAC_ADDRESS || '60-15-6F-20-4A-F0');
    const lastDiscoveredAt = parseTimestamp(input.camera_last_discovered_at);
    const currentIp = input.current_camera_ip;
    if (!states.includes(input.camera_discovery_state as typeof states[number])
      || !normalizedMac || normalizedMac !== expectedMac
      || !(currentIp === null || isPrivateIpv4(currentIp))
      || lastDiscoveredAt === undefined
      || (input.camera_discovery_state === 'found' && (currentIp === null || typeof lastDiscoveredAt !== 'string'))
      || (input.camera_discovery_state !== 'found' && currentIp !== null)) return undefined;
    discoveryFields = {
      camera_discovery_state: input.camera_discovery_state as CameraGatewayRuntimeStatus['camera_discovery_state'],
      camera_mac: normalizedMac,
      current_camera_ip: currentIp as string | null,
      camera_last_discovered_at: lastDiscoveredAt,
    };
  }
  return {
    camera_state: input.camera_state as CameraGatewayRuntimeStatus['camera_state'],
    detection_state: input.detection_state as CameraGatewayRuntimeStatus['detection_state'],
    counting_state: input.counting_state as CameraGatewayRuntimeStatus['counting_state'],
    api_sync_state: input.api_sync_state as CameraGatewayRuntimeStatus['api_sync_state'],
    last_frame_received_at: timestamps.last_frame_received_at as string | null,
    detection_last_seen_at: timestamps.detection_last_seen_at as string | null,
    counting_last_update_at: timestamps.counting_last_update_at as string | null,
    detected_animal_count: input.detected_animal_count as number | null,
    inside_track_count: input.inside_track_count as number,
    outside_track_count: input.outside_track_count as number,
    new_entry_count: input.new_entry_count as number,
    initial_occupancy_count: input.initial_occupancy_count as number | null,
    ...discoveryFields,
    updated_at: new Date().toISOString(),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  applyApiCors(req, res);
  setCameraCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed.' }); return; }
  if (!cameraGatewayConfigured()) {
    res.status(503).json({ error: 'Camera gateway is not configured.' });
    return;
  }

  const suppliedToken = req.headers['x-camera-gateway-token'];
  const expectedToken = (process.env.CAMERA_GATEWAY_TOKEN || '').trim();
  if (typeof suppliedToken !== 'string' || !tokenMatches(suppliedToken, expectedToken)) {
    res.status(401).json({ error: 'Camera gateway authentication failed.' });
    return;
  }

  const ownerId = (process.env.CAMERA_OWNER_USER_ID || '').trim();
  try {
    await persistCameraServiceHeartbeat(ownerId);
    const runtimeStatus = parseRuntimeStatus(req.body);
    if (runtimeStatus === undefined) {
      res.status(422).json({ error: 'Invalid camera runtime status.' });
      return;
    }
    if (runtimeStatus) await persistCameraGatewayRuntimeStatus(ownerId, runtimeStatus);
    res.status(204).end();
  } catch (error) {
    console.error('Could not persist the camera gateway service heartbeat.', error);
    res.status(503).json({ error: 'Hindi ma-save ang gateway heartbeat.' });
  }
}
