/**
 * GoDrive concurrent dev runner
 * Starts backend (port 5000) and frontend (port 3000) together.
 * Usage:  node scripts/dev.js        (from repo root)
 *         npm run dev                (from frontend/ — calls node ../scripts/dev.js)
 */

'use strict';

const { spawn } = require('child_process');
const path = require('path');

const root        = path.resolve(__dirname, '..');
const backendDir  = path.join(root, 'backend');
const frontendDir = path.join(root, 'frontend');

const isWin = process.platform === 'win32';

function startProcess(label, cmd, args, cwd, color) {
  const C = { green: '\x1b[32m', blue: '\x1b[34m', reset: '\x1b[0m' };
  const c = C[color] || C.reset;

  // On Windows we must use shell to resolve npm/npx — but NOT for node itself
  const useShell = cmd !== process.execPath;

  const proc = spawn(cmd, args, {
    cwd,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin && useShell,
    env: { ...process.env },
    windowsHide: true,
  });

  proc.stdout.on('data', (d) =>
    d.toString().trimEnd().split('\n').forEach((l) => console.log(`${c}[${label}]${C.reset} ${l}`))
  );
  proc.stderr.on('data', (d) =>
    d.toString().trimEnd().split('\n').forEach((l) => console.error(`${c}[${label}]${C.reset} ${l}`))
  );
  proc.on('exit', (code) => console.log(`${c}[${label}]${C.reset} process exited (${code})`));

  return proc;
}

// Kill any stale process on port 5000 first
function killPort5000(cb) {
  if (!isWin) return cb();
  const killer = spawn('powershell', [
    '-NoProfile', '-Command',
    `$ids = (Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique; foreach ($id in $ids) { if ($id -and $id -ne 0) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }`,
  ], { stdio: 'inherit', shell: false, windowsHide: true });
  killer.on('exit', cb);
}

console.log('\x1b[1m🚀 GoDrive Dev Runner\x1b[0m');
console.log('  Backend  → http://localhost:5000');
console.log('  Frontend → http://localhost:3000\n');

killPort5000(() => {
  // Backend: use node executable directly (no shell needed)
  const backend = startProcess(
    'Backend ',
    process.execPath,
    ['--watch', 'server.js'],
    backendDir,
    'green'
  );

  // Frontend: use npm (needs shell on Windows)
  const frontend = startProcess(
    'Frontend',
    'npm',
    ['run', 'dev:vite'],
    frontendDir,
    'blue'
  );

  function shutdown() {
    console.log('\n\x1b[33mShutting down both servers…\x1b[0m');
    try { backend.kill('SIGTERM');  } catch {}
    try { frontend.kill('SIGTERM'); } catch {}
    setTimeout(() => process.exit(0), 1500);
  }

  process.on('SIGINT',  shutdown);
  process.on('SIGTERM', shutdown);
});
