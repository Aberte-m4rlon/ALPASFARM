import React, { useState } from 'react';
import { LiveObjectDetectionCamera } from './LiveObjectDetectionCamera';
import { AnimalQrScanStage } from './AnimalQrScanStage';
import type { Animal, InventoryItem, HealthRecord } from '../../../types';

export interface CameraFirstHealthModalProps {
  open: boolean;
  onClose: () => void;
  farmAnimals?: Animal[];
  inventory?: InventoryItem[];
  currentUserId?: string;
  isSuperAdmin?: boolean;
  preselectedAnimalId?: string;
  onSuccess?: (record?: HealthRecord) => void;
}

export interface HealthScanResult {
  detectedSpecies: 'Goat' | 'Sheep' | 'Unknown';
  speciesLabelTagalog: string;
  matchedAnimal: Animal | null;
  condition?: 'Maayos' | 'Bantayan' | 'Kailangan ng Atensyon' | 'Kailangan ng Gamot';
  conditionSummary?: string;
  structuredObservations?: { category: string; finding: string; visibility: 'visible' | 'limited' | 'not_visible' }[];
  visualObservations: string[];
  suggestedConditions: string[];
  healthStatus: 'healthy' | 'monitor' | 'attention' | 'medication';
  healthStatusLabel: string;
  recommendation: string;
  limitations?: string[];
  notesSnippet: string;
  capturedImageUrl?: string;
  croppedImageUrl?: string;
  scannedAt: string;
}

export type CameraLifecycleState =
  | 'INITIALIZING'
  | 'DETECTING'
  | 'GOAT_DETECTED'
  | 'SHEEP_DETECTED'
  | 'OTHER_DETECTED'
  | 'UNCERTAIN'
  | 'NO_DETECTION'
  | 'CAPTURING'
  | 'ANALYZING'
  | 'RESULT'
  | 'ERROR';

function CameraFirstHealthFlow({
  onClose,
  farmAnimals = [],
  currentUserId,
  onSuccess,
}: Omit<CameraFirstHealthModalProps, 'open' | 'preselectedAnimalId' | 'inventory' | 'isSuperAdmin'>) {
  const [identifiedAnimal, setIdentifiedAnimal] = useState<Animal | null>(null);
  const [uploadWithoutQr, setUploadWithoutQr] = useState(false);

  if (!identifiedAnimal && !uploadWithoutQr) {
    return (
      <AnimalQrScanStage
        animals={farmAnimals}
        currentUserId={currentUserId}
        onAnimalFound={setIdentifiedAnimal}
        onUploadImage={() => setUploadWithoutQr(true)}
        onClose={onClose}
      />
    );
  }

  return (
    <LiveObjectDetectionCamera
      onClose={onClose}
      preselectedAnimalId={identifiedAnimal?.id}
      initialScannerMode={uploadWithoutQr ? 'upload' : 'camera'}
      onHealthCheckSaved={(record) => onSuccess?.(record)}
    />
  );
}

export function CameraFirstHealthModal(props: CameraFirstHealthModalProps) {
  if (!props.open) return null;

  return (
    <CameraFirstHealthFlow
      onClose={props.onClose}
      farmAnimals={props.farmAnimals}
      currentUserId={props.currentUserId}
      onSuccess={props.onSuccess}
    />
  );
}

export default CameraFirstHealthModal;