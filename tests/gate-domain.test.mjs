import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/gateDomain.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  getActiveAnimals,
  getGateAnimalSets,
  gateMovementDebounceKey,
  isGateScanDebounced,
  resolveFarmAnimalQr,
  shouldPlayNewActiveAlertSound,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
);

const identitySource = await readFile(new URL('../src/lib/supabaseIdentity.ts', import.meta.url), 'utf8');
const identityCompiled = ts.transpileModule(identitySource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { isSupabaseAuthUserId } = await import(
  'data:text/javascript;base64,' + Buffer.from(identityCompiled).toString('base64')
);

const farmId = 'farm-1';
const animals = [
  { id: 'animal-1', user_id: farmId, tag_id: 'G-001', name: 'Maya', species: 'Goat' },
  { id: 'animal-2', user_id: farmId, tag_id: 'S-002', name: 'Bituin', species: 'Sheep' },
  { id: 'animal-3', user_id: 'other-farm', tag_id: 'G-003', name: 'Other farm', species: 'Goat' },
  { id: 'animal-4', user_id: farmId, tag_id: 'G-004', name: 'Archived', species: 'Goat', archived: true },
  { id: 'animal-5', user_id: farmId, tag_id: 'G-005', name: 'Sold', species: 'Goat', is_sold: true },
];

test('accepts Supabase UUID identities and rejects Firebase UIDs before UUID database queries', () => {
  assert.equal(isSupabaseAuthUserId('9a3f51a0-0461-4ef0-a30b-42b93c54d20f'), true);
  assert.equal(isSupabaseAuthUserId('0oq1XXXO8VRm3wqUJVuMaqKrkHS2'), false);
  assert.equal(isSupabaseAuthUserId(null), false);
});

test('verifies an existing AlpasFarm QR JSON for the active farm', () => {
  const result = resolveFarmAnimalQr(
    JSON.stringify({ type: 'alpasfarm_animal', animalId: 'animal-1', farmId }),
    farmId,
    animals,
  );
  assert.equal(result.status, 'verified');
  if (result.status === 'verified') assert.equal(result.animal.tag_id, 'G-001');
});

test('supports existing public URL and raw tag QR formats', () => {
  assert.equal(resolveFarmAnimalQr('https://alpasfarm.vercel.app/public/S-002', farmId, animals).status, 'verified');
  const rawTag = resolveFarmAnimalQr('g-001', farmId, animals);
  assert.equal(rawTag.status, 'verified');
  if (rawTag.status === 'verified') assert.equal(rawTag.animal.id, 'animal-1');
});

test('rejects foreign-farm, archived, sold, malformed, and unknown QR values', () => {
  const foreign = resolveFarmAnimalQr(
    JSON.stringify({ type: 'alpasfarm_animal', animalId: 'animal-1', farmId: 'other-farm' }),
    farmId,
    animals,
  );
  assert.equal(foreign.status, 'unknown');
  assert.equal(resolveFarmAnimalQr('animal-3', farmId, animals).status, 'unknown');
  assert.equal(resolveFarmAnimalQr('G-004', farmId, animals).status, 'unknown');
  assert.equal(resolveFarmAnimalQr('G-005', farmId, animals).status, 'unknown');
  assert.equal(resolveFarmAnimalQr('{broken', farmId, animals).status, 'unknown');
  assert.equal(resolveFarmAnimalQr('not-registered', farmId, animals).status, 'unknown');
});

test('active herd excludes archived and sold animals', () => {
  assert.deepEqual(getActiveAnimals(animals).map((animal) => animal.id), ['animal-1', 'animal-2', 'animal-3']);
});

test('reconciliation returns verified identities, current inside set, and unaccounted IDs', () => {
  const { confirmed, inside, missing } = getGateAnimalSets(['animal-1', 'animal-2', 'animal-4'], [
    { animal_id: 'animal-1', direction: 'entry', qr_verified: true, created_at: '2026-10-02T10:00:00Z' },
    { animal_id: 'animal-2', direction: 'entry', qr_verified: true, created_at: '2026-10-02T10:01:00Z' },
    { animal_id: 'animal-2', direction: 'exit', qr_verified: true, created_at: '2026-10-02T10:02:00Z' },
    { animal_id: 'animal-4', direction: 'entry', qr_verified: false, created_at: '2026-10-02T10:03:00Z' },
  ]);
  assert.deepEqual([...confirmed].sort(), ['animal-1', 'animal-2']);
  assert.deepEqual([...inside], ['animal-1']);
  assert.deepEqual(missing, ['animal-4']);
});

test('five-animal return scenario names only Coco until Coco has a verified QR entry', () => {
  const expected = ['bella', 'luna', 'coco', 'max', 'snow'];
  const returned = [
    { animal_id: 'bella', direction: 'entry', qr_verified: true, created_at: '2026-10-03T09:00:00Z' },
    { animal_id: 'luna', direction: 'entry', qr_verified: true, created_at: '2026-10-03T09:01:00Z' },
    { animal_id: 'max', direction: 'entry', qr_verified: true, created_at: '2026-10-03T09:02:00Z' },
    { animal_id: 'snow', direction: 'entry', qr_verified: true, created_at: '2026-10-03T09:03:00Z' },
  ];
  const firstPass = getGateAnimalSets(expected, returned);
  assert.equal(firstPass.confirmed.size, 4);
  assert.equal(firstPass.inside.size, 4);
  assert.deepEqual(firstPass.missing, ['coco']);

  const rescanned = getGateAnimalSets(expected, [
    ...returned,
    { animal_id: 'coco', direction: 'entry', qr_verified: true, created_at: '2026-10-03T09:10:00Z' },
  ]);
  assert.equal(rescanned.confirmed.size, 5);
  assert.equal(rescanned.inside.size, 5);
  assert.deepEqual(rescanned.missing, []);
});

test('QR scans are debounced without blocking a later scan', () => {
  assert.equal(isGateScanDebounced(10_000, 29_999, 20_000), true);
  assert.equal(isGateScanDebounced(10_000, 30_000, 20_000), false);
  assert.equal(isGateScanDebounced(undefined, 30_000, 20_000), false);
  assert.equal(isGateScanDebounced(30_000, 29_000, 20_000), false);
});

test('entry and exit for one animal remain separate movements in the same session', () => {
  const lastMovements = new Map([[gateMovementDebounceKey('animal-1', 'entry'), 10_000]]);
  assert.equal(isGateScanDebounced(lastMovements.get(gateMovementDebounceKey('animal-1', 'entry')), 11_000, 20_000), true);
  assert.equal(isGateScanDebounced(lastMovements.get(gateMovementDebounceKey('animal-1', 'exit')), 11_000, 20_000), false);
});

test('sound is opt-in and only requests a tone for a new active alert', () => {
  const seen = new Set(['alert-old']);
  const alerts = [
    { id: 'alert-old', status: 'active' },
    { id: 'alert-new', status: 'active' },
    { id: 'alert-closed', status: 'resolved' },
  ];
  assert.equal(shouldPlayNewActiveAlertSound(false, seen, alerts), false);
  assert.equal(shouldPlayNewActiveAlertSound(true, seen, alerts), true);
  assert.equal(shouldPlayNewActiveAlertSound(true, new Set(['alert-old', 'alert-new']), alerts), false);
});

test('Vercel API CORS only reflects configured origins', async () => {
  const corsSource = await readFile(new URL('../api/_lib/cors.ts', import.meta.url), 'utf8');
  const corsCompiled = ts.transpileModule(corsSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { applyApiCors } = await import(
    'data:text/javascript;base64,' + Buffer.from(corsCompiled).toString('base64')
  );
  const originalOrigins = process.env.ALLOWED_FRONTEND_ORIGINS;
  process.env.ALLOWED_FRONTEND_ORIGINS = 'https://alpasfarm.vercel.app, https://preview.alpasfarm.vercel.app';
  try {
    const createResponse = () => {
      const headers = new Map();
      return { headers, setHeader: (name, value) => headers.set(name.toLowerCase(), value) };
    };
    const blocked = createResponse();
    applyApiCors({ headers: { origin: 'https://attacker.example' } }, blocked);
    assert.equal(blocked.headers.get('access-control-allow-origin'), undefined);
    assert.equal(blocked.headers.get('vary'), 'Origin');

    const allowed = createResponse();
    applyApiCors({ headers: { origin: 'https://preview.alpasfarm.vercel.app' } }, allowed);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://preview.alpasfarm.vercel.app');
  } finally {
    if (originalOrigins === undefined) delete process.env.ALLOWED_FRONTEND_ORIGINS;
    else process.env.ALLOWED_FRONTEND_ORIGINS = originalOrigins;
  }
});

const trackerSource = await readFile(new URL('../src/lib/gateTracking.ts', import.meta.url), 'utf8');
const trackerCompiled = ts.transpileModule(trackerSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { GateAnimalTracker } = await import(
  'data:text/javascript;base64,' + Buffer.from(trackerCompiled).toString('base64')
);

test('keeps a temporary goat track and detects a top-to-bottom gate entry once', () => {
  const tracker = new GateAnimalTracker();
  const detection = (y, x = 0.35) => ({
    species: 'goat', confidence: 0.91,
    box: [x, y - 0.08, x + 0.18, y + 0.08],
  });
  assert.equal(tracker.update([detection(0.3)], 1_000, 0.55, 'top-to-bottom').tracks.length, 0);
  const stable = tracker.update([detection(0.42)], 2_000, 0.55, 'top-to-bottom');
  assert.equal(stable.tracks.length, 1);
  const entry = tracker.update([detection(0.62)], 3_000, 0.55, 'top-to-bottom');
  assert.equal(entry.crossings.length, 1);
  assert.equal(entry.crossings[0].trackingId, stable.tracks[0].id);
  assert.equal(entry.crossings[0].direction, 'entry');
  assert.equal(tracker.update([detection(0.72)], 4_000, 0.55, 'top-to-bottom').crossings.length, 0);
});

test('detects a reverse crossing as exit and preserves separate simultaneous tracks', () => {
  const tracker = new GateAnimalTracker();
  const make = (species, x, y) => ({ species, confidence: 0.88, box: [x, y - 0.07, x + 0.14, y + 0.07] });
  tracker.update([make('goat', 0.1, 0.75), make('sheep', 0.65, 0.3)], 1_000, 0.55, 'top-to-bottom');
  const stable = tracker.update([make('goat', 0.11, 0.63), make('sheep', 0.66, 0.44)], 2_000, 0.55, 'top-to-bottom');
  assert.equal(stable.tracks.length, 2);
  const reverse = tracker.update([make('goat', 0.12, 0.42), make('sheep', 0.67, 0.60)], 3_000, 0.55, 'top-to-bottom');
  assert.deepEqual(reverse.crossings.map((crossing) => crossing.direction), ['exit', 'entry']);
  assert.equal(new Set(reverse.tracks.map((track) => track.id)).size, 2);
});

test('uses recent movement to keep same-species tracks through a crossing', () => {
  const tracker = new GateAnimalTracker();
  const make = (centerX) => ({
    species: 'goat', confidence: 0.9,
    box: [centerX - 0.06, 0.2, centerX + 0.06, 0.4],
  });
  tracker.update([make(0.25), make(0.75)], 1_000, 0.7, 'top-to-bottom');
  const stable = tracker.update([make(0.4), make(0.6)], 2_000, 0.7, 'top-to-bottom');
  const leftTrackId = stable.tracks.find((track) => track.center.x < 0.5)?.id;
  const rightTrackId = stable.tracks.find((track) => track.center.x > 0.5)?.id;
  tracker.update([make(0.6), make(0.4)], 3_000, 0.7, 'top-to-bottom');
  const passed = tracker.update([make(0.75), make(0.25)], 4_000, 0.7, 'top-to-bottom');
  assert.equal(passed.tracks.find((track) => track.center.x > 0.5)?.id, leftTrackId);
  assert.equal(passed.tracks.find((track) => track.center.x < 0.5)?.id, rightTrackId);
});

test('marks only a measured prolonged stop near the gate for caretaker review', () => {
  const tracker = new GateAnimalTracker();
  const detection = (y) => ({ species: 'sheep', confidence: 0.89, box: [0.4, y - 0.08, 0.58, y + 0.08] });
  for (let second = 1; second <= 9; second += 1) {
    tracker.update([detection(0.52)], second * 1_000, 0.55, 'top-to-bottom');
  }
  const crossing = tracker.update([detection(0.64)], 10_000, 0.55, 'top-to-bottom').crossings[0];
  assert.equal(crossing.direction, 'entry');
  assert.equal(crossing.observation, 'prolonged_stop');
});
