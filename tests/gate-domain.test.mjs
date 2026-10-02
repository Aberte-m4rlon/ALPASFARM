import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/gateDomain.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { getActiveAnimals, getGateAnimalSets, resolveFarmAnimalQr } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
);

const farmId = 'farm-1';
const animals = [
  { id: 'animal-1', user_id: farmId, tag_id: 'G-001', name: 'Maya', species: 'Goat' },
  { id: 'animal-2', user_id: farmId, tag_id: 'S-002', name: 'Bituin', species: 'Sheep' },
  { id: 'animal-3', user_id: 'other-farm', tag_id: 'G-003', name: 'Other farm', species: 'Goat' },
  { id: 'animal-4', user_id: farmId, tag_id: 'G-004', name: 'Archived', species: 'Goat', archived: true },
  { id: 'animal-5', user_id: farmId, tag_id: 'G-005', name: 'Sold', species: 'Goat', is_sold: true },
];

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
