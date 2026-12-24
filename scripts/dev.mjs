// Starts the backend (port 5000) and the frontend dev server (port 5173) together with one command:  npm run dev
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

const run = (name, args) => {
  const child = spawn(npm, args, {
    cwd: path.join(root, name),
    stdio: 'inherit',
    shell: isWin,
  });
  child.on('exit', (code) => {
    if (code) console.error(`\n[${name}] exited with code ${code}`);
    shutdown(code || 0);
  });
  return child;
};

const children = [run('backend', ['start']), run('frontend', ['run', 'dev'])];
let closing = false;
function shutdown(code) {
  if (closing) return;
  closing = true;
  children.forEach((c) => { try { c.kill(); } catch {} });
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
console.log('\nStarting My School ...  Open http://localhost:5173 in your browser.\n');
