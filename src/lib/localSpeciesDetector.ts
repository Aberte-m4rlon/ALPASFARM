import * as ort from 'onnxruntime-web/wasm';
import wasmBinaryUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import type { BoundingBox, LiveDetectedObject, LiveObjectDetectionResult } from './cameraUtils';

const MODEL_SIZE = 320;
const CONFIDENCE_THRESHOLD = 0.4;
const NMS_IOU_THRESHOLD = 0.45;
const MAX_DETECTIONS = 20;
const MODEL_URL = `${import.meta.env.BASE_URL}models/goat_sheep_yolov8n.onnx`;

// Bundle the matching ORT WebAssembly binary with Vite so production does not
// depend on a CDN or on a guessed node_modules-relative URL.
ort.env.wasm.wasmPaths = { wasm: wasmBinaryUrl };
ort.env.wasm.numThreads = 1;

interface Candidate {
  classId: 0 | 1;
  confidence: number;
  box: [number, number, number, number];
}

let sessionPromise: Promise<ort.InferenceSession> | null = null;

async function getSession(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = ort.InferenceSession.create(MODEL_URL, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    }).catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

export function preloadLocalSpeciesDetector(): Promise<ort.InferenceSession> {
  return getSession();
}

function prepareInput(canvas: HTMLCanvasElement): {
  tensor: ort.Tensor;
  scale: number;
  padX: number;
  padY: number;
} {
  const scale = Math.min(MODEL_SIZE / canvas.width, MODEL_SIZE / canvas.height);
  const resizedWidth = Math.max(1, Math.round(canvas.width * scale));
  const resizedHeight = Math.max(1, Math.round(canvas.height * scale));
  const padX = Math.floor((MODEL_SIZE - resizedWidth) / 2);
  const padY = Math.floor((MODEL_SIZE - resizedHeight) / 2);

  const letterbox = document.createElement('canvas');
  letterbox.width = MODEL_SIZE;
  letterbox.height = MODEL_SIZE;
  const context = letterbox.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Hindi mabasa ang camera frame.');

  context.fillStyle = 'rgb(114, 114, 114)';
  context.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, padX, padY, resizedWidth, resizedHeight);

  const pixels = context.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data;
  const channelSize = MODEL_SIZE * MODEL_SIZE;
  const input = new Float32Array(channelSize * 3);
  for (let pixel = 0; pixel < channelSize; pixel += 1) {
    input[pixel] = pixels[pixel * 4] / 255;
    input[channelSize + pixel] = pixels[pixel * 4 + 1] / 255;
    input[channelSize * 2 + pixel] = pixels[pixel * 4 + 2] / 255;
  }

  return {
    tensor: new ort.Tensor('float32', input, [1, 3, MODEL_SIZE, MODEL_SIZE]),
    scale,
    padX,
    padY,
  };
}

function intersectionOverUnion(a: Candidate['box'], b: Candidate['box']): number {
  const left = Math.max(a[0], b[0]);
  const top = Math.max(a[1], b[1]);
  const right = Math.min(a[2], b[2]);
  const bottom = Math.min(a[3], b[3]);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  return intersection / Math.max(Number.EPSILON, areaA + areaB - intersection);
}

function decodeOutput(
  output: ort.Tensor,
  canvas: HTMLCanvasElement,
  scale: number,
  padX: number,
  padY: number,
): Candidate[] {
  const dims = output.dims;
  if (dims.length !== 3 || dims[0] !== 1 || dims[1] < 6) {
    throw new Error(`Hindi inaasahang detector output: ${dims.join('×')}`);
  }

  // This detector was exported by Ultralytics as [1, 4 + 2 classes, candidates].
  const values = output.data as Float32Array;
  const candidateCount = dims[2];
  const at = (channel: number, index: number) => values[channel * candidateCount + index];
  const candidates: Candidate[] = [];

  for (let index = 0; index < candidateCount; index += 1) {
    const goatScore = at(4, index);
    const sheepScore = at(5, index);
    const classId: 0 | 1 = sheepScore > goatScore ? 1 : 0;
    const confidence = classId === 0 ? goatScore : sheepScore;
    if (!Number.isFinite(confidence) || confidence < CONFIDENCE_THRESHOLD) continue;

    const centerX = at(0, index);
    const centerY = at(1, index);
    const width = at(2, index);
    const height = at(3, index);
    const x1 = Math.max(0, Math.min(canvas.width, (centerX - width / 2 - padX) / scale));
    const y1 = Math.max(0, Math.min(canvas.height, (centerY - height / 2 - padY) / scale));
    const x2 = Math.max(0, Math.min(canvas.width, (centerX + width / 2 - padX) / scale));
    const y2 = Math.max(0, Math.min(canvas.height, (centerY + height / 2 - padY) / scale));
    if (x2 <= x1 || y2 <= y1) continue;

    candidates.push({
      classId,
      confidence,
      box: [x1 / canvas.width, y1 / canvas.height, x2 / canvas.width, y2 / canvas.height],
    });
  }

  const kept: Candidate[] = [];
  candidates.sort((a, b) => b.confidence - a.confidence);
  for (const candidate of candidates) {
    if (kept.some((item) => item.classId === candidate.classId && intersectionOverUnion(item.box, candidate.box) > NMS_IOU_THRESHOLD)) {
      continue;
    }
    kept.push(candidate);
    if (kept.length >= MAX_DETECTIONS) break;
  }
  return kept;
}

function toLiveObject(candidate: Candidate, index: number): LiveDetectedObject {
  const [x1, y1, x2, y2] = candidate.box;
  const sheep = candidate.classId === 1;
  const boundingBox: BoundingBox = {
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
  };
  return {
    id: `local-${sheep ? 'sheep' : 'goat'}-${index + 1}`,
    type: sheep ? 'SHEEP' : 'GOAT',
    label: sheep ? 'Tupa' : 'Kambing',
    species: sheep ? 'sheep' : 'goat',
    confidence: candidate.confidence,
    boundingBox,
  };
}

export async function detectLocalLivestock(
  canvas: HTMLCanvasElement,
): Promise<LiveObjectDetectionResult> {
  if (!canvas.width || !canvas.height) {
    return {
      success: false,
      detections: [],
      count_goats: 0,
      count_sheep: 0,
      multiple_targets: false,
      status_message: 'Walang mabasang larawan mula sa camera.',
    };
  }

  const session = await getSession();
  const { tensor, scale, padX, padY } = prepareInput(canvas);
  const result = await session.run({ [session.inputNames[0]]: tensor });
  const output = result[session.outputNames[0]];
  if (!output) throw new Error('Walang output ang local animal detector.');

  const candidates = decodeOutput(output, canvas, scale, padX, padY);
  const detections = candidates.map(toLiveObject);
  const count_goats = detections.filter((detection) => detection.type === 'GOAT').length;
  const count_sheep = detections.filter((detection) => detection.type === 'SHEEP').length;

  return {
    success: true,
    detections,
    count_goats,
    count_sheep,
    multiple_targets: detections.length > 1,
    status_message: detections.length
      ? `Nakita ang ${detections.length} kambing o tupa.`
      : 'Walang nakitang kambing o tupa sa frame na ito.',
  };
}
