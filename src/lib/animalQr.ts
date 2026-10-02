import type { Animal } from '../types';

export function buildAnimalQrPayload(animal: Pick<Animal, 'id' | 'user_id'>): string {
  return JSON.stringify({
    type: 'alpasfarm_animal',
    animalId: animal.id,
    farmId: animal.user_id,
  });
}