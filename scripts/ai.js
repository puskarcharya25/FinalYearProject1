// Runs the Python assistant from its own environment in ai/.venv.
//   node scripts/ai.js setup   installs it (once)
//   node scripts/ai.js test    runs its tests and prints its accuracy
//   node scripts/ai.js         starts it
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ai = fileURLToPath(new URL('../ai/', import.meta.url));
const windows = process.platform === 'win32';
const python = join(ai, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');

if (process.argv[2] === 'setup') {
  const run = (command, args) => {
    const { status, error } = spawnSync(command, args, { stdio: 'inherit' });
    if (error || status !== 0) {
      console.error(`\nNOT READY: "${command}" ${error ? 'was not found. Install Python 3.10 or newer' : 'failed'}.`);
      process.exit(1);
    }
  };
  run(windows ? 'python' : 'python3', ['-m', 'venv', join(ai, '.venv')]);
  run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', join(ai, 'requirements.txt')]);
  console.log('READY: the assistant is installed. Start the app with: npm run dev');
} else if (!existsSync(python)) {
  console.log('The assistant is off. To turn it on, run "npm run ai:setup" once, then restart.');
} else if (process.argv[2] === 'test') {
  const tests = spawnSync(python, ['-W', 'ignore::FutureWarning', '-m', 'unittest'], { cwd: ai, stdio: 'inherit' });
  const report = spawnSync(python, ['evaluate.py'], { cwd: ai, stdio: 'inherit' });
  process.exit(tests.status || report.status || 0);
} else {
  const child = spawn(python, [join(ai, 'server.py')], { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('exit', (code) => process.exit(code ?? 0));
}
