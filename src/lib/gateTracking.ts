import type { GateDirection } from './gateMonitoring';

export type GateSpecies = 'goat' | 'sheep';
export type GateFlow = 'top-to-bottom' | 'bottom-to-top';
export type GateMovementObservation = 'normal' | 'slow_approach' | 'prolonged_stop';

export interface GateDetectionBox {
  species: GateSpecies;
  confidence: number;
  box: [number, number, number, number];
}

export interface GateTrack {
  id: string;
  species: GateSpecies;
  confidence: number;
  box: [number, number, number, number];
  center: { x: number; y: number };
  firstSeenAt: number;
  lastSeenAt: number;
  consecutiveHits: number;
  consecutiveMisses: number;
  speed: number;
  stationaryMs: number;
  movement: 'normal' | 'slow' | 'stopped';
  observation: GateMovementObservation;
  lastCrossing: {
    direction: GateDirection;
    at: number;
    confidence: number;
    observation: GateMovementObservation;
  } | null;
  previousCenter: { x: number; y: number; at: number } | null;
}

export interface GateCrossing {
  trackingId: string;
  species: GateSpecies;
  direction: GateDirection;
  confidence: number;
  at: number;
  observation: GateMovementObservation;
}

export interface GateTrackingResult {
  tracks: GateTrack[];
  crossings: GateCrossing[];
}

const TRACK_TTL_MS = 5_000;
const MAX_CENTER_DISTANCE = 0.22;
const MIN_IOU_FOR_MATCH = 0.015;
const TRACK_CONFIRMATION_HITS = 2;
const CROSSING_COOLDOWN_MS = 2_000;

function center(box: [number, number, number, number]) {
  return { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 };
}

function intersectionOverUnion(a: GateTrack['box'], b: GateDetectionBox['box']): number {
  const width = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const height = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const intersection = width * height;
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  return intersection / Math.max(Number.EPSILON, areaA + areaB - intersection);
}

/**
 * Short-lived camera tracker for the current gate view. Tracks are temporary,
 * species-scoped, and never count as registered animal identities.
 */
export class GateAnimalTracker {
  private tracks = new Map<string, GateTrack>();
  private nextTrackNumber = 1;

  update(
    detections: readonly GateDetectionBox[],
    at: number,
    gateLineY: number,
    entryFlow: GateFlow,
  ): GateTrackingResult {
    const live = [...this.tracks.values()].filter((track) => at - track.lastSeenAt <= TRACK_TTL_MS);
    const candidates: Array<{ track: GateTrack; detectionIndex: number; score: number }> = [];

    for (const track of live) {
      for (let detectionIndex = 0; detectionIndex < detections.length; detectionIndex += 1) {
        const detection = detections[detectionIndex];
        if (track.species !== detection.species) continue;
        const nextCenter = center(detection.box);
        const elapsed = Math.max(0, (at - track.lastSeenAt) / 1_000);
        const previous = track.previousCenter;
        const previousElapsed = previous ? Math.max(0.001, (track.lastSeenAt - previous.at) / 1_000) : 0;
        const predictionScale = previous && elapsed <= 2 ? Math.min(1, elapsed / previousElapsed) : 0;
        const predictedCenter = previous
          ? {
              x: track.center.x + (track.center.x - previous.x) * predictionScale,
              y: track.center.y + (track.center.y - previous.y) * predictionScale,
            }
          : track.center;
        const distance = Math.hypot(nextCenter.x - predictedCenter.x, nextCenter.y - predictedCenter.y);
        const overlap = intersectionOverUnion(track.box, detection.box);
        if (distance > MAX_CENTER_DISTANCE && overlap < MIN_IOU_FOR_MATCH) continue;
        // Short-term motion prediction reduces ID swaps when similar animals pass.
        // Box overlap still helps through slow movement; this is not visual re-identification.
        candidates.push({ track, detectionIndex, score: distance * 0.95 + (1 - overlap) * 0.05 });
      }
    }

    candidates.sort((a, b) => a.score - b.score);
    const assignedTracks = new Set<string>();
    const assignedDetections = new Set<number>();
    const matched = new Map<string, number>();
    for (const candidate of candidates) {
      if (assignedTracks.has(candidate.track.id) || assignedDetections.has(candidate.detectionIndex)) continue;
      assignedTracks.add(candidate.track.id);
      assignedDetections.add(candidate.detectionIndex);
      matched.set(candidate.track.id, candidate.detectionIndex);
    }

    const crossings: GateCrossing[] = [];
    for (const track of live) {
      const detectionIndex = matched.get(track.id);
      if (detectionIndex === undefined) {
        track.consecutiveMisses += 1;
        track.consecutiveHits = 0;
        continue;
      }

      const detection = detections[detectionIndex];
      const nextCenter = center(detection.box);
      const previous = { ...track.center, at: track.lastSeenAt };
      const observationBeforeUpdate = track.observation;
      const elapsedSeconds = Math.max(0.001, (at - track.lastSeenAt) / 1_000);
      const missedFrames = track.consecutiveMisses;
      const distance = Math.hypot(nextCenter.x - track.center.x, nextCenter.y - track.center.y);
      track.speed = distance / elapsedSeconds;
      track.stationaryMs = track.speed < 0.018 && Math.abs(nextCenter.y - gateLineY) < 0.18
        ? track.stationaryMs + at - track.lastSeenAt
        : 0;
      track.movement = track.stationaryMs >= 5_000 ? 'stopped' : track.speed < 0.045 ? 'slow' : 'normal';
      track.observation = track.stationaryMs >= 8_000
        ? 'prolonged_stop'
        : track.stationaryMs >= 5_000
          ? 'slow_approach'
          : 'normal';

      const crossedDown = previous.y < gateLineY && nextCenter.y >= gateLineY;
      const crossedUp = previous.y > gateLineY && nextCenter.y <= gateLineY;
      const crossed = crossedDown || crossedUp;
      const cooldownComplete = !track.lastCrossing || at - track.lastCrossing.at >= CROSSING_COOLDOWN_MS;
      if (crossed && cooldownComplete) {
        const followsEntryFlow = entryFlow === 'top-to-bottom' ? crossedDown : crossedUp;
        const direction: GateDirection = followsEntryFlow ? 'entry' : 'exit';
        const observation = observationBeforeUpdate !== 'normal' ? observationBeforeUpdate : track.observation;
        track.lastCrossing = { direction, at, confidence: detection.confidence, observation };
        crossings.push({
          trackingId: track.id,
          species: track.species,
          direction,
          confidence: detection.confidence,
          at,
          observation,
        });
      }

      track.previousCenter = previous;
      track.center = nextCenter;
      track.box = detection.box;
      track.confidence = detection.confidence;
      track.lastSeenAt = at;
      track.consecutiveHits = missedFrames > 0 ? 1 : track.consecutiveHits + 1;
      track.consecutiveMisses = 0;
    }

    for (let index = 0; index < detections.length; index += 1) {
      if (assignedDetections.has(index)) continue;
      const detection = detections[index];
      const point = center(detection.box);
      const id = `T-${String(this.nextTrackNumber++).padStart(3, '0')}`;
      this.tracks.set(id, {
        id,
        species: detection.species,
        confidence: detection.confidence,
        box: detection.box,
        center: point,
        firstSeenAt: at,
        lastSeenAt: at,
        consecutiveHits: 1,
        consecutiveMisses: 0,
        speed: 0,
        stationaryMs: 0,
        movement: 'normal',
        observation: 'normal',
        lastCrossing: null,
        previousCenter: null,
      });
    }

    for (const [id, track] of this.tracks) {
      if (at - track.lastSeenAt > TRACK_TTL_MS || track.consecutiveMisses > 4) this.tracks.delete(id);
    }

    return {
      tracks: [...this.tracks.values()]
        .filter((track) => track.consecutiveHits >= TRACK_CONFIRMATION_HITS && at - track.lastSeenAt <= 2_500)
        .map((track) => ({ ...track, box: [...track.box] as GateTrack['box'], center: { ...track.center } })),
      crossings,
    };
  }

  reset(): void {
    this.tracks.clear();
    this.nextTrackNumber = 1;
  }
}
