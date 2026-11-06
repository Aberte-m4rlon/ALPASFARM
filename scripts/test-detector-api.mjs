import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const serverRoot = join(root, 'ml-server');
const candidates = process.platform === 'win32'
  ? [join(serverRoot, '.venv', 'Scripts', 'python.exe'), 'python']
  : [join(serverRoot, '.venv', 'bin', 'python'), 'python3', 'python'];
const python = candidates.find((candidate) => candidate === 'python' || candidate === 'python3' || existsSync(candidate));

if (!python) {
  console.error('Python was not found. Create ml-server/.venv and install ml-server/requirements-test.txt.');
  process.exit(1);
}

const result = spawnSync(python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_detector_api.py'], {
  cwd: serverRoot,
  stdio: 'inherit',
  shell: process.platform === 'win32' && python === 'python',
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
