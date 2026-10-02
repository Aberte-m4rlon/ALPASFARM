/**
 * cameraML.ts — Camera Utilities & Types for AlpasFarm Health Scanner
 *
 * On-device goat/sheep detection plus cautious, rule-based visible observations.
 * The camera scan path does not send images to an external AI service.
 */

import {
  captureVideoFrame,
  fileToCanvas,
  canvasToBlob,
  optimizeImageForAI,
} from './cameraUtils';
import { detectLocalLivestock } from './localSpeciesDetector';
import { runRuleBasedScreening } from './ruleBasedScreening';
import {
  LivestockAngle,
  AngleClassificationResult,
  classifyLivestockAngle,
} from './angleClassifier';

export {
  captureVideoFrame,
  fileToCanvas,
  canvasToBlob,
  optimizeImageForAI,
  classifyLivestockAngle,
};
export type { LivestockAngle, AngleClassificationResult };

export const MODEL_VERSION = 'goat-sheep-yolov8n-local-rules-v1';
export const INPUT_SIZE = 224;
export const MIN_QUALITY_SCORE = 40;
export const LOW_CONFIDENCE_THRESHOLD = 0.52;

// ── Types ─────────────────────────────────────────────────────────────────────

export type VisualIndicator =
  | 'NORMAL'
  | 'LOW_ACTIVITY'
  | 'ABNORMAL_POSTURE'
  | 'VISIBLE_EYE_ABNORMALITY'
  | 'VISIBLE_SKIN_ABNORMALITY'
  | 'POOR_BODY_CONDITION'
  | 'POSSIBLE_LAMENESS'
  | 'VISIBLE_DISCHARGE'
  | 'OTHER_VISIBLE_ABNORMALITY';

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface DetectedIndicator {
  indicator: VisualIndicator;
  label: string;
  riskPoints: number;
  confidence: number | null;
  description: string;
  boundingBox?: number[] | null;  // [x1, y1, x2, y2] normalized 0..1
}

export interface BoundingBoxDetection {
  class_id: number;
  class_name: string;
  confidence: number;
  box: number[]; // [x1, y1, x2, y2] normalized 0..1
}

export interface ImageQualityReport {
  score: number;        // 0–100
  passed: boolean;
  issues: string[];
  guidance: string[];
}

export interface GoatDetectionResult {
  detected: boolean;
  multipleDetected: boolean;
  confidence: number;   // 0–1
  message: string;
}

export interface LivestockSpeciesDetection {
  detected: boolean;
  species: 'Goat' | 'Sheep' | 'Other';
  label: string;
  confidence: number;
}

export interface ScanResult {
  // Detection
  goatDetected: boolean;
  goatDetectionConfidence: number;
  multipleAnimals: boolean;
  nonTargetClass?: string | null;
  species?: 'goat' | 'sheep' | 'other' | 'unknown' | string | null;
  boundingBoxes?: BoundingBoxDetection[];
  detectionEngine?: string;

  // Detected Viewing Angle
  detectedAngle?: LivestockAngle | null;
  angleLabel?: string | null;
  angleTagalog?: string | null;
  angleClinicalFocus?: string | null;
  angleGuidance?: string | null;
  angleConfidence?: number | null;

  // Risk scoring
  riskScore: number;         // 0–100, transparent additive scoring
  riskLevel: RiskLevel;
  riskLevelLabel: string;    // human-readable
  riskLevelColor: string;    // CSS color
  riskLevelEmoji: string;

  // AI confidence
  confidence: number | null;
  confidencePercent: number | null;

  // Detected visual indicators
  indicators: DetectedIndicator[];
  primaryIndicators: string[];

  // Combined with farm data
  combinedRiskScore: number | null;
  combinedFactors: string[];

  // Recommendation
  recommendation: string;
  recommendedActions: string[];

  // Explanation
  explanation: string;

  // Metadata
  modelVersion: string;
  scanType: 'image' | 'video';
  timestamp: string;
  qualityReport: ImageQualityReport;
  disclaimer: string;
  isReliable: boolean;

  // Detailed Clinical Findings
  possibleConditions?: string[];
  observations?: string[];

  // Temperature & Thermal Findings (STRICTLY NULL — RGB camera cannot measure temperature)
  estimatedTemperature?: number | null;
  temperatureStatus?: 'normal' | 'mild_elevation' | 'fever' | 'hypothermia' | null;
  temperatureConfidence?: number | null;
  thermalIndicators?: string[];
  temperatureExplanation?: string | null;

  // Legacy field
  prediction: 'normal_appearance' | 'possible_health_concern' | 'low_confidence';
  label: string;
  labelColor: string;
}

export interface FarmHealthContext {
  animalId?: string;
  animalName?: string;
  animalType?: string;
  scanType?: 'image' | 'video';
  farmContext?: FarmHealthContext;
  temperature?: number | null;
  heartRate?: number | null;
  weightKg?: number | null;
  previousWeightKg?: number | null;
  healthStatus?: string;
  healthRiskScore?: number;
  lastHealthRecordDaysAgo?: number;
  recentIllnesses?: string[];
  vaccinationStatus?: string;
  ageMonths?: number;
  sex?: string;
  breedingStatus?: string;
  [key: string]: any;
}

export interface TrainedClassifierWeights {
  weights: number[];
  bias: number;
  mean: number[];
  std: number[];
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  trainingSamples: number;
  trainedAt: string;
  version: string;
}

export interface TrainingImage {
  imageElement: HTMLImageElement | HTMLCanvasElement;
  label: 'normal_appearance' | 'possible_health_concern';
}

// ── Lightweight Prewarm / No-Op ──────────────────────────────────────────────
export async function loadMobileNet(): Promise<any | null> {
  // Kept as a legacy compatibility hook; the active scan uses the local ONNX detector.
  return null;
}

export function loadSavedWeights(): TrainedClassifierWeights | null {
  return null;
}

export function saveWeights(_weights: TrainedClassifierWeights): void {
  // No-op
}

export async function trainClassifier(
  _images: TrainingImage[],
  _options: any = {}
): Promise<TrainedClassifierWeights> {
  return {
    weights: [],
    bias: 0,
    mean: [],
    std: [],
    accuracy: 1.0,
    precision: 1.0,
    recall: 1.0,
    f1: 1.0,
    trainingSamples: 0,
    trainedAt: new Date().toISOString(),
    version: MODEL_VERSION,
  };
}

// ── Image Quality Check ──────────────────────────────────────────────────────
export function checkImageQuality(canvas: HTMLCanvasElement): ImageQualityReport {
  const issues: string[] = [];
  const guidance: string[] = [];
  let score = 85;

  const width = canvas.width;
  const height = canvas.height;

  if (width < 200 || height < 200) {
    score -= 30;
    issues.push('Masyadong maliit ang resolusyon ng larawan.');
    guidance.push('Gamitin ang mas mataas na resolution ng camera.');
  }

  return {
    score: Math.max(10, Math.min(100, score)),
    passed: score >= MIN_QUALITY_SCORE,
    issues,
    guidance,
  };
}

// ── Livestock Species Identification ──────────────────────────────────────────
export async function identifyLivestockSpecies(
  canvas: HTMLCanvasElement
): Promise<LivestockSpeciesDetection> {
  try {
    const localResult = await detectLocalLivestock(canvas);
    const detection = localResult.detections[0];
    if (localResult.success && detection) {
      const isSheep = detection.type === 'SHEEP';
      return {
        detected: true,
        species: isSheep ? 'Sheep' : 'Goat',
        label: isSheep ? 'Tupa ang nakita' : 'Kambing ang nakita',
        confidence: detection.confidence ?? 0,
      };
    }
    return {
      detected: false,
      species: 'Other',
      label: 'Hindi kambing o tupa ang nakita',
      confidence: 0,
    };
  } catch (error) {
    console.warn('[LocalSpeciesDetector] Detection failed:', error);
    return {
      detected: false,
      species: 'Other',
      label: 'Hindi maihanda ang local animal detector',
      confidence: 0,
    };
  }
}

// ── High-Level Health Scan Wrapper ────────────────────────────────────────────
export async function runHealthScan(
  canvas: HTMLCanvasElement,
  farmContext?: FarmHealthContext,
  _options: any = {}
): Promise<ScanResult> {
  const speciesResult = await detectLocalLivestock(canvas);
  const animalDetections = speciesResult.detections.filter((item) => item.type === 'GOAT' || item.type === 'SHEEP');
  const expectedSpecies = farmContext?.animalType?.toLowerCase();
  const matchingDetection = expectedSpecies === 'goat' || expectedSpecies === 'sheep'
    ? animalDetections.find((item) => item.species === expectedSpecies)
    : animalDetections[0];
  const detected = Boolean(speciesResult.success && matchingDetection);
  const isSheep = matchingDetection?.type === 'SHEEP';
  const quality = runRuleBasedScreening(canvas);
  const qualityReport: ImageQualityReport = {
    score: quality.quality.score,
    passed: quality.quality.passed,
    issues: quality.quality.issues,
    guidance: quality.quality.guidance,
  };
  const concerns = quality.findings.filter((item) => item.status === 'concern');
  const hasConcerns = concerns.length > 0;
  const insufficient = quality.status === 'insufficient_info';
  const riskLevel: RiskLevel = hasConcerns ? 'MODERATE' : 'LOW';
  const riskScore = hasConcerns ? 35 : 0;
  const riskLevelLabel = insufficient
    ? 'Hindi sapat ang larawan'
    : hasConcerns
      ? 'Bantayan ang visual sign'
      : 'Walang malinaw na visual sign';
  const riskLevelColor = hasConcerns ? '#D97706' : '#16A34A';
  const riskLevelEmoji = hasConcerns || insufficient ? '🟡' : '🟢';
  const observations = quality.findings.map((finding) => `${finding.targetLabel}: ${finding.label}`);
  const possibleConcerns = concerns.map((finding) => `${finding.targetLabel}: ${finding.description}`);
  const recommendation = insufficient
    ? 'Kumuha ng mas maliwanag at mas malapit na larawan para makita ang mga bahagi ng alaga.'
    : hasConcerns
      ? 'May napansing visual sign. Magkaroon ng manual health check o kumonsulta sa beterinaryo.'
      : 'Ipagpatuloy ang regular na pagmamasid sa alaga.';
  const indicators: DetectedIndicator[] = quality.findings.map((finding) => ({
    indicator: finding.target === 'eye'
      ? 'VISIBLE_EYE_ABNORMALITY'
      : finding.target === 'coat'
        ? 'VISIBLE_SKIN_ABNORMALITY'
        : finding.target === 'posture'
          ? 'ABNORMAL_POSTURE'
          : finding.target === 'nose'
            ? 'VISIBLE_DISCHARGE'
            : 'OTHER_VISIBLE_ABNORMALITY',
    label: `${finding.targetLabel}: ${finding.label}`,
    riskPoints: finding.status === 'concern' ? 20 : 0,
    confidence: null,
    description: finding.description,
  }));

  return {
    goatDetected: detected,
    goatDetectionConfidence: matchingDetection?.confidence ?? 0,
    multipleAnimals: animalDetections.length > 1,
    nonTargetClass: detected ? null : 'Hindi matukoy na kambing o tupa',
    species: detected ? (isSheep ? 'sheep' : 'goat') : 'unknown',
    boundingBoxes: matchingDetection ? [{
      class_id: isSheep ? 1 : 0,
      class_name: isSheep ? 'sheep' : 'goat',
      confidence: matchingDetection.confidence ?? 0,
      box: [
        matchingDetection.boundingBox.x,
        matchingDetection.boundingBox.y,
        matchingDetection.boundingBox.x + matchingDetection.boundingBox.width,
        matchingDetection.boundingBox.y + matchingDetection.boundingBox.height,
      ],
    }] : [],
    detectionEngine: 'on-device-yolov8n',
    riskScore,
    riskLevel,
    riskLevelLabel,
    riskLevelColor,
    riskLevelEmoji,
    confidence: null,
    confidencePercent: null,
    indicators,
    primaryIndicators: indicators.slice(0, 3).map((i) => i.label),
    combinedRiskScore: null,
    combinedFactors: [],
    recommendation,
    recommendedActions: [recommendation],
    explanation: insufficient
      ? 'Hindi sapat ang larawan upang masuri ang lahat ng nakikitang bahagi.'
      : hasConcerns
        ? 'May napansing visual sign sa lokal na image check; hindi ito diagnosis.'
        : 'Walang malinaw na visual sign na napansin sa lokal na image check.',
    modelVersion: MODEL_VERSION,
    scanType: 'image',
    timestamp: new Date().toISOString(),
    qualityReport,
    disclaimer: 'Paunang visual screening lamang ito. Hindi ito pamalit sa pagsusuri ng lisensyadong beterinaryo.',
    isReliable: qualityReport.passed && detected,
    possibleConditions: [],
    observations,
    estimatedTemperature: null, // STRICTLY null: camera cannot measure temperature
    temperatureStatus: null,
    temperatureConfidence: 0,
    thermalIndicators: ['Hindi nasukat ang temperatura sa pamamagitan ng camera.'],
    temperatureExplanation: 'Walang pisikal na thermometer na ginamit.',
    prediction: insufficient ? 'low_confidence' : hasConcerns ? 'possible_health_concern' : 'normal_appearance',
    label: riskLevelLabel,
    labelColor: riskLevelColor,
  };
}

export async function analyzeVideoFrames(
  canvases: HTMLCanvasElement[],
  farmContext?: FarmHealthContext
): Promise<ScanResult> {
  const primaryCanvas = canvases[Math.floor(canvases.length / 2)] || canvases[0];
  return runHealthScan(primaryCanvas, farmContext);
}
