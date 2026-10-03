export type DomainGateDirection = 'entry' | 'exit';

export interface DomainGateEvent {
  animal_id: string;
  direction: DomainGateDirection;
  qr_verified: boolean;
  created_at: string;
}

export interface FarmAnimalQrRecord {
  id: string;
  user_id: string;
  tag_id: string;
  name: string;
  species: string;
  archived?: boolean | null;
  is_sold?: boolean | null;
  status?: string | null;
}

export type FarmQrResolution<T extends FarmAnimalQrRecord = FarmAnimalQrRecord> =
  | { status: 'verified'; animal: T }
  | { status: 'unknown'; message: string };

export function getActiveAnimals<T extends {
  id: string;
  archived?: boolean | null;
  is_sold?: boolean | null;
  status?: string | null;
}>(animals: T[]): T[] {
  return animals.filter((animal) =>
    animal.archived !== true &&
    animal.is_sold !== true &&
    animal.status?.toLowerCase() !== 'sold' &&
    animal.status?.toLowerCase() !== 'deceased' &&
    animal.status?.toLowerCase() !== 'transferred',
  );
}

export function isGateScanDebounced(priorScanAt: number | undefined, now: number, debounceMs: number): boolean {
  return priorScanAt !== undefined && now >= priorScanAt && now - priorScanAt < debounceMs;
}

export function gateMovementDebounceKey(animalId: string, direction: DomainGateDirection): string {
  return `${animalId}:${direction}`;
}

export function shouldPlayNewActiveAlertSound(
  soundEnabled: boolean,
  seenAlertIds: ReadonlySet<string>,
  alerts: readonly { id: string; status: string }[],
): boolean {
  return soundEnabled && alerts.some((alert) => alert.status === 'active' && !seenAlertIds.has(alert.id));
}

export function getGateAnimalSets(expectedIds: string[], events: readonly DomainGateEvent[]) {
  const confirmed = new Set(events.filter((event) => event.qr_verified).map((event) => event.animal_id));
  const latestDirection = new Map<string, DomainGateDirection>();
  for (const event of events.filter((candidate) => candidate.qr_verified).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    latestDirection.set(event.animal_id, event.direction);
  }
  const inside = new Set(
    [...latestDirection.entries()].filter(([, direction]) => direction === 'entry').map(([id]) => id),
  );
  const missing = expectedIds.filter((id) => !confirmed.has(id));
  return { confirmed, inside, missing };
}

export function resolveFarmAnimalQr<T extends FarmAnimalQrRecord>(
  rawValue: string,
  farmId: string,
  farmAnimals: T[],
): FarmQrResolution<T> {
  const decoded = rawValue.trim();
  if (!decoded) return { status: 'unknown', message: 'Walang nabasang QR content.' };

  let reference: string;
  if (decoded.startsWith('{')) {
    try {
      const payload = JSON.parse(decoded) as {
        type?: unknown;
        animalId?: unknown;
        farmId?: unknown;
      };
      if (
        payload.type !== 'alpasfarm_animal' ||
        typeof payload.animalId !== 'string' ||
        typeof payload.farmId !== 'string'
      ) {
        return { status: 'unknown', message: 'Hindi valid na AlpasFarm animal QR.' };
      }
      if (payload.farmId !== farmId) {
        return { status: 'unknown', message: 'Ang QR na ito ay nakatala sa ibang bukid.' };
      }
      reference = payload.animalId;
    } catch {
      return { status: 'unknown', message: 'Hindi mabasa ang animal QR.' };
    }
  } else {
    const urlReference = decoded.match(/\/(?:animals|public)\/([^/?#]+)/i)?.[1];
    try {
      reference = decodeURIComponent(urlReference ?? decoded);
    } catch {
      return { status: 'unknown', message: 'Hindi mabasa ang animal QR reference.' };
    }
  }

  const normalizedReference = reference.toLowerCase();
  const animal = getActiveAnimals(farmAnimals).find((candidate) =>
    candidate.user_id === farmId &&
    (candidate.id.toLowerCase() === normalizedReference ||
      candidate.tag_id.trim().toLowerCase() === normalizedReference),
  );
  if (!animal) {
    return { status: 'unknown', message: 'Hindi ma-verify ang QR sa mga aktibong hayop ng bukid na ito.' };
  }
  return { status: 'verified', animal };
}
