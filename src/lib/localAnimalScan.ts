import {
  canvasToBlob,
  cropCanvasToBoundingBox,
  fileToCanvas,
  type BoundingBox,
} from './cameraUtils';
import { detectLocalLivestock, preloadLocalSpeciesDetector } from './localSpeciesDetector';
import { runRuleBasedScreening, type RuleFinding } from './ruleBasedScreening';

export interface LocalObservation {
  category: string;
  finding: string;
  visibility: 'visible' | 'limited' | 'not_visible';
}

export interface LocalAnimalScanResponse {
  success: boolean;
  detected: boolean;
  animal_type: 'goat' | 'sheep' | 'unknown';
  animal_label: string;
  condition: 'Maayos' | 'Bantayan' | 'Kailangan ng Atensyon' | 'Kailangan ng Gamot';
  condition_summary: string;
  observations: LocalObservation[];
  visual_observations: string[];
  action: string;
  limitations: string[];
  recommendation: string;
  image_quality: 'good' | 'poor';
  multiple_animals: boolean;
  health_status: 'healthy' | 'monitor' | 'needs_attention' | 'unknown';
  possible_concerns: string[];
  needs_attention: boolean;
  needs_medication: false;
  reason: 'needs_better_image' | 'not_goat_or_sheep' | 'multiple_animals' | null;
  animal_id?: string | null;
}

export interface LocalScannedAnimal {
  id: string;
  species: 'goat' | 'sheep';
  label: string;
  boundingBox: BoundingBox;
  bodyOrientation: string;
  visualObservations: string[];
  possibleHealthConcerns: string[];
  needsManualCheck: boolean;
  healthStatus: 'healthy' | 'monitor' | 'attention';
}

export interface LocalAnimalScanResult {
  success: boolean;
  detected: boolean;
  animalCount: number;
  animals: LocalScannedAnimal[];
  overallMessage: string;
  recommendation: string;
  engine: string;
  modelVersion: string;
  error?: string;
  rawResponse: LocalAnimalScanResponse;
}

export interface LocalUploadedAnimalDetection {
  species: 'goat' | 'sheep';
  label: 'KAMBING' | 'TUPA';
  displayNumber?: number;
  confidence: number;
  boundingBox: BoundingBox;
}

export interface LocalUploadedImageAnalysisResult {
  success: boolean;
  detectedGoatOrSheep: boolean;
  goatCount: number;
  sheepCount: number;
  detections: LocalUploadedAnimalDetection[];
  statusBadge: string;
  condition?: LocalAnimalScanResponse['condition'];
  conditionSummary?: string;
  observations?: string[];
  recommendation?: string;
  rawScanResult?: LocalAnimalScanResult | null;
  error?: string;
}

function findingVisibility(finding: RuleFinding): LocalObservation['visibility'] {
  if (finding.status === 'insufficient_info') return 'limited';
  return 'visible';
}

function emptyResult(
  reason: LocalAnimalScanResponse['reason'],
  message: string,
  animalId?: string,
): LocalAnimalScanResult {
  const rawResponse: LocalAnimalScanResponse = {
    success: false,
    detected: false,
    animal_type: 'unknown',
    animal_label: 'Hindi matukoy',
    condition: 'Bantayan',
    condition_summary: message,
    observations: [],
    visual_observations: [],
    action: 'Kumuha muli ng malinaw na larawan ng iisang kambing o tupa.',
    limitations: ['Hindi natukoy nang maayos ang hayop sa larawan.'],
    recommendation: 'Kumuha muli ng malinaw na larawan ng iisang kambing o tupa.',
    image_quality: 'poor',
    multiple_animals: reason === 'multiple_animals',
    health_status: 'unknown',
    possible_concerns: [],
    needs_attention: false,
    needs_medication: false,
    reason,
    animal_id: animalId,
  };
  return {
    success: false,
    detected: false,
    animalCount: 0,
    animals: [],
    overallMessage: message,
    recommendation: rawResponse.recommendation,
    engine: 'on-device-yolov8n',
    modelVersion: 'goat-sheep-yolov8n-local-rules-v1',
    rawResponse,
  };
}

export async function scanAnimalLocally(
  canvas: HTMLCanvasElement,
  expectedSpecies?: 'goat' | 'sheep',
  animalId?: string,
): Promise<LocalAnimalScanResult> {
  const detection = await detectLocalLivestock(canvas);
  if (!detection.success || detection.detections.length === 0) {
    return emptyResult('not_goat_or_sheep', 'Walang kambing o tupa na nakita sa larawan.', animalId);
  }

  const detectedAnimals = detection.detections.filter((item) => item.type === 'GOAT' || item.type === 'SHEEP');
  if (expectedSpecies && !detectedAnimals.some((item) => item.species === expectedSpecies)) {
    return emptyResult('not_goat_or_sheep', 'Hindi tugma ang hayop sa QR code. Iharap ang nakarehistrong kambing o tupa.', animalId);
  }
  if (detectedAnimals.length !== 1) {
    return emptyResult('multiple_animals', 'Iisang kambing o tupa lamang ang dapat makita sa scan.', animalId);
  }

  const detectedAnimal = detectedAnimals[0];
  const species = detectedAnimal.species as 'goat' | 'sheep';
  const visual = runRuleBasedScreening(canvas);
  const concerns = visual.findings.filter((item) => item.status === 'concern');
  const hasConcern = concerns.length > 0;
  const insufficient = visual.status === 'insufficient_info';
  const condition: LocalAnimalScanResponse['condition'] = hasConcern || insufficient ? 'Bantayan' : 'Maayos';
  const healthStatus: LocalAnimalScanResponse['health_status'] = insufficient
    ? 'unknown'
    : hasConcern
      ? 'monitor'
      : 'healthy';
  const observations = visual.findings.map((item) => ({
    category: item.targetLabel,
    finding: item.description,
    visibility: findingVisibility(item),
  }));
  const visualObservations = visual.findings.map((item) => `${item.targetLabel}: ${item.label}`);
  const possibleConcerns = concerns.map((item) => `${item.targetLabel}: ${item.description}`);
  const recommendation = insufficient
    ? 'Hindi sapat ang larawan para sa ilang visual check. Kumuha ng mas maliwanag at mas malapit na larawan.'
    : hasConcern
      ? 'May napansing visual sign na dapat tingnan nang personal. Magkaroon ng manual health check o kumonsulta sa beterinaryo.'
      : 'Walang malinaw na visual sign na napansin. Ipagpatuloy ang regular na pagmamasid.';
  const conditionSummary = insufficient
    ? 'Hindi sapat ang larawan upang masuri ang lahat ng nakikitang bahagi.'
    : hasConcern
      ? 'May napansing visual sign na kailangan bantayan; hindi ito diagnosis.'
      : 'Walang malinaw na visual sign na napansin sa larawang ito.';
  const limitations = [
    'Paunang visual screening lamang ito; hindi ito diagnosis at hindi pamalit sa beterinaryo.',
    'Hindi sinusukat ng camera ang temperatura, tibok ng puso, o paghinga.',
  ];
  if (insufficient) limitations.push(...visual.quality.issues);

  const rawResponse: LocalAnimalScanResponse = {
    success: true,
    detected: true,
    animal_type: species,
    animal_label: species === 'sheep' ? 'Tupa' : 'Kambing',
    condition,
    condition_summary: conditionSummary,
    observations,
    visual_observations: visualObservations,
    action: recommendation,
    limitations,
    recommendation,
    image_quality: visual.quality.passed ? 'good' : 'poor',
    multiple_animals: false,
    health_status: healthStatus,
    possible_concerns: possibleConcerns,
    needs_attention: hasConcern,
    needs_medication: false,
    reason: insufficient ? 'needs_better_image' : null,
    animal_id: animalId,
  };

  const animalStatus = hasConcern || insufficient ? 'attention' : 'healthy';
  const animal: LocalScannedAnimal = {
    id: animalId || `local-${Date.now()}`,
    species,
    label: species === 'sheep' ? 'TUPA' : 'KAMBING',
    boundingBox: detectedAnimal.boundingBox,
    bodyOrientation: 'hindi nasuri',
    visualObservations,
    possibleHealthConcerns: possibleConcerns,
    needsManualCheck: hasConcern || insufficient,
    healthStatus: animalStatus,
  };

  return {
    success: true,
    detected: true,
    animalCount: 1,
    animals: [animal],
    overallMessage: conditionSummary,
    recommendation,
    engine: 'on-device-yolov8n + local visual rules',
    modelVersion: 'goat-sheep-yolov8n-local-rules-v1',
    rawResponse,
  };
}

export async function processLocalUploadedImage(file: File): Promise<{
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
}> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type.toLowerCase())) {
    throw new Error('Pumili ng JPG, PNG, o WEBP na larawan.');
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Masyadong malaki ang larawan. Maximum na 20MB.');

  const source = await fileToCanvas(file);
  const maxDimension = 1280;
  const scale = Math.min(1, maxDimension / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Hindi mabuo ang image canvas.');
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    blob: await canvasToBlob(canvas, 0.88),
    width: canvas.width,
    height: canvas.height,
    canvas,
  };
}

function canvasFromDataUrl(dataUrl: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Hindi mabuo ang image canvas.'));
      context.drawImage(image, 0, 0);
      resolve(canvas);
    };
    image.onerror = () => reject(new Error('Hindi mabasa ang larawan.'));
    image.src = dataUrl;
  });
}

export async function detectUploadedAnimalsLocally(dataUrl: string) {
  const canvas = await canvasFromDataUrl(dataUrl);
  const result = await detectLocalLivestock(canvas);
  const detections = result.detections
    .filter((item) => item.type === 'GOAT' || item.type === 'SHEEP')
    .sort((a, b) => a.boundingBox.x - b.boundingBox.x)
    .map((item, index) => ({
      species: item.type === 'SHEEP' ? 'sheep' as const : 'goat' as const,
      label: item.type === 'SHEEP' ? 'TUPA' as const : 'KAMBING' as const,
      displayNumber: result.detections.length > 1 ? index + 1 : undefined,
      confidence: item.confidence ?? 0,
      boundingBox: item.boundingBox,
    }));
  const goatCount = detections.filter((item) => item.species === 'goat').length;
  const sheepCount = detections.length - goatCount;
  const statusBadge = detections.length === 0
    ? 'Walang kambing o tupa na nakita sa larawan.'
    : `${goatCount ? `${goatCount} kambing` : ''}${goatCount && sheepCount ? ' • ' : ''}${sheepCount ? `${sheepCount} tupa` : ''} ang nakita`;

  return {
    success: true,
    detectedGoatOrSheep: detections.length > 0,
    goatCount,
    sheepCount,
    detections,
    statusBadge,
    recommendation: detections.length ? undefined : 'Siguraduhing malinaw at nakikita ang kambing o tupa sa larawan.',
  };
}

export async function scanSelectedUploadedAnimalLocally(
  imageDataUrl: string,
  selectedAnimal: LocalUploadedAnimalDetection,
  registeredAnimalId?: string,
) {
  const fullCanvas = await canvasFromDataUrl(imageDataUrl);
  const croppedCanvas = cropCanvasToBoundingBox(fullCanvas, selectedAnimal.boundingBox, 0.15);
  const scanResult = await scanAnimalLocally(croppedCanvas, selectedAnimal.species, registeredAnimalId);
  return {
    scanResult,
    croppedDataUrl: croppedCanvas.toDataURL('image/jpeg', 0.9),
    croppedBlob: await canvasToBlob(croppedCanvas, 0.9),
  };
}

export { preloadLocalSpeciesDetector };
