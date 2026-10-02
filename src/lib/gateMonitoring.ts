import { supabase } from './supabase';

export type GateDirection = 'entry' | 'exit';
export type GateSessionStatus = 'monitoring' | 'reconciled' | 'cancelled';
export type GateAlertStatus = 'active' | 'acknowledged' | 'resolved';

export interface GateDevice {
  id: string;
  user_id: string;
  name: string;
  location: string | null;
  is_active: boolean;
}

export interface GateSession {
  id: string;
  user_id: string;
  gate_id: string;
  status: GateSessionStatus;
  expected_animal_ids: string[];
  expected_count: number;
  entered_count: number;
  exited_count: number;
  missing_count: number;
  reconciliation_window_minutes: number;
  started_at: string;
  ended_at: string | null;
}

export interface GateEvent {
  id: string;
  session_id: string;
  user_id: string;
  gate_id: string;
  animal_id: string;
  direction: GateDirection;
  species_detected: 'goat' | 'sheep';
  qr_verified: boolean;
  confidence: number;
  tracking_id: string | null;
  created_at: string;
}

export interface GateAlert {
  id: string;
  session_id: string;
  user_id: string;
  animal_id: string;
  alert_type: 'unaccounted';
  message: string;
  status: GateAlertStatus;
  created_at: string;
  resolved_at: string | null;
}

export interface FinishGateResult {
  success: boolean;
  session_id: string;
  expected_count: number;
  entered_count: number;
  exited_count: number;
  unaccounted_ids: string[];
  unaccounted_count: number;
}

export interface VerifiedGateQr {
  verified: boolean;
  verification_id?: string;
  animal_id?: string;
  farm_id?: string;
  message?: string;
}

function unwrap<T>(data: unknown): T {
  return (Array.isArray(data) ? data[0] : data) as T;
}

function requireData<T>(data: unknown, error: { message: string } | null): T {
  if (error) throw new Error(error.message);
  if (!data) throw new Error('The gate request returned no data.');
  return unwrap<T>(data);
}

export async function ensureMainGate(userId: string): Promise<GateDevice> {
  const { data, error } = await supabase
    .from('gate_devices')
    .upsert(
      { user_id: userId, name: 'Main Gate', location: 'Farm entrance', is_active: true },
      { onConflict: 'user_id,name' },
    )
    .select('id,user_id,name,location,is_active')
    .single();
  return requireData<GateDevice>(data, error);
}

export async function startGateSession(
  gateId: string,
  expectedAnimalIds: string[],
  windowMinutes: number,
): Promise<GateSession> {
  const { data, error } = await supabase.rpc('start_gate_session', {
    p_gate_id: gateId,
    p_expected_animal_ids: [...new Set(expectedAnimalIds)],
    p_reconciliation_window_minutes: windowMinutes,
  });
  return requireData<GateSession>(data, error);
}

export async function getActiveGateSession(userId: string): Promise<GateSession | null> {
  const { data, error } = await supabase
    .from('gate_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'monitoring')
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as GateSession | null;
}

export async function getLatestGateSession(userId: string): Promise<GateSession | null> {
  const { data, error } = await supabase
    .from('gate_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as GateSession | null;
}

export async function listGateEvents(sessionId: string): Promise<GateEvent[]> {
  const { data, error } = await supabase
    .from('gate_events')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(250);
  if (error) throw new Error(error.message);
  return (data ?? []) as GateEvent[];
}

export async function listGateAlerts(sessionId: string): Promise<GateAlert[]> {
  const { data, error } = await supabase
    .from('gate_alerts')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as GateAlert[];
}

export async function verifyGateQr(sessionId: string, qrPayload: string): Promise<VerifiedGateQr> {
  const { data, error } = await supabase.rpc('verify_gate_qr', {
    p_session_id: sessionId,
    p_qr_payload: qrPayload,
  });
  return requireData<VerifiedGateQr>(data, error);
}

export async function recordGateMovement(input: {
  sessionId: string;
  verificationId: string;
  direction: GateDirection;
  species: 'goat' | 'sheep';
  confidence: number;
  trackingId: string;
}): Promise<{ success: boolean; duplicate: boolean; event_id: string }> {
  const { data, error } = await supabase.rpc('record_gate_movement', {
    p_session_id: input.sessionId,
    p_verification_id: input.verificationId,
    p_direction: input.direction,
    p_species_detected: input.species,
    p_confidence: input.confidence,
    p_tracking_id: input.trackingId,
  });
  return requireData<{ success: boolean; duplicate: boolean; event_id: string }>(data, error);
}

export async function finishGateSession(sessionId: string): Promise<FinishGateResult> {
  const { data, error } = await supabase.rpc('finish_gate_session', { p_session_id: sessionId });
  return requireData<FinishGateResult>(data, error);
}

export async function setGateAlertStatus(
  alertId: string,
  status: Exclude<GateAlertStatus, 'active'>,
): Promise<void> {
  const { error } = await supabase.rpc('set_gate_alert_status', {
    p_alert_id: alertId,
    p_status: status,
  });
  if (error) throw new Error(error.message);
}

export async function cancelGateSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_gate_session', { p_session_id: sessionId });
  if (error) throw new Error(error.message);
}

export { getActiveAnimals, getGateAnimalSets } from './gateDomain';
