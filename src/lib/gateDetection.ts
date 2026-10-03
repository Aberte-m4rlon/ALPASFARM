import { supabase } from './supabase';

export interface GateDetectorStatus {
  model_loaded: boolean;
  weights_present: boolean;
  classes: string[];
  model_version: string;
  model_error: string | null;
}

export interface GatePrediction {
  class: 'goat' | 'sheep';
  confidence: number;
  bbox: { x1: number; y1: number; x2: number; y2: number };
}

export interface GateDetectionResult {
  success: true;
  counts: { goat: number; sheep: number; total: number };
  predictions: GatePrediction[];
  model_version: string;
  image: { width: number; height: number };
}

async function authenticatedRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const { data, error } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (error || !accessToken) throw new Error('Sign in again to use the livestock detector.');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35_000);
  try {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${accessToken}`);
    return await fetch(path, { ...init, headers, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Livestock detection took too long. Try scanning again.');
    }
    throw new Error('Could not reach the private livestock detector.');
  } finally {
    window.clearTimeout(timeout);
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({})) as { error?: unknown };
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'The livestock detector could not complete this scan.');
  }
  return data as T;
}

export async function getGateDetectorStatus(): Promise<GateDetectorStatus> {
  const response = await authenticatedRequest('/api/gate/detect');
  return readResponse<GateDetectorStatus>(response);
}

export async function waitForGateDetector(timeoutMs = 25_000): Promise<GateDetectorStatus> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const status = await getGateDetectorStatus();
    if (!status.weights_present) {
      throw new Error('Hindi pa naibabalik sa ML service ang pribadong goat/sheep best.pt weights.');
    }
    if (status.model_error) {
      throw new Error(status.model_error.includes('exactly goat and sheep')
        ? 'Ang detector ay dapat may eksaktong goat at sheep classes.'
        : 'Nasa ML service ang weights pero hindi ma-load ang detector.');
    }
    if (status.model_loaded) {
      const classes = new Set(status.classes.map((name) => name.toLowerCase()));
      if (classes.size !== 2 || !classes.has('goat') || !classes.has('sheep')) {
        throw new Error('Ang detector ay dapat may eksaktong goat at sheep classes.');
      }
      return status;
    }
    if (Date.now() >= deadline) throw new Error('Masyadong matagal mag-load ang goat/sheep detector. Subukan muli.');
    await new Promise((resolve) => window.setTimeout(resolve, 1_000));
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Could not prepare a camera frame for livestock detection.'));
      else resolve(blob);
    }, 'image/jpeg', 0.78);
  });
}

export async function detectGateLivestock(canvas: HTMLCanvasElement): Promise<GateDetectionResult> {
  if (!canvas.width || !canvas.height) throw new Error('No readable camera frame is available.');
  const image = await canvasToJpeg(canvas);
  const response = await authenticatedRequest('/api/gate/detect', {
    method: 'POST',
    headers: { 'Content-Type': image.type || 'image/jpeg' },
    body: image,
  });
  const data = await readResponse<GateDetectionResult>(response);
  if (
    data.success !== true || !Array.isArray(data.predictions) || !data.counts ||
    !Number.isInteger(data.image?.width) || data.image.width < 1 ||
    !Number.isInteger(data.image?.height) || data.image.height < 1
  ) {
    throw new Error('The livestock detector returned an invalid response.');
  }

  const predictions = data.predictions.filter((item): item is GatePrediction =>
    (item.class === 'goat' || item.class === 'sheep') &&
    Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1 &&
    [item.bbox?.x1, item.bbox?.y1, item.bbox?.x2, item.bbox?.y2].every(Number.isFinite),
  );
  return { ...data, predictions };
}
