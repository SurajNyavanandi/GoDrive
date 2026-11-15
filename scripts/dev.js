/**
 * Mana Drivers - Unified Fullstack Development Runner
 * Starts Express Backend (Port 5000) and Vite Frontend (Port 3000) concurrently.
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const frontendDir = path.resolve(rootDir, 'frontend');
const backendDir = path.resolve(rootDir, 'backend');

console.log('\x1b[36m%s\x1b[0m', '=======================================================');
console.log('\x1b[36m%s\x1b[0m', '    🚗 Mana Drivers — Starting Fullstack Dev Servers   ');
console.log('\x1b[36m%s\x1b[0m', '    Backend:  http://localhost:5000                   ');
console.log('\x1b[36m%s\x1b[0m', '    Frontend: http://localhost:3000                   ');
console.log('\x1b[36m%s\x1b[0m', '=======================================================');

// Resolve vite binary directly to avoid shell/path quoting issues on Windows
let viteBin = path.resolve(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');
if (!fs.existsSync(viteBin)) {
  viteBin = path.resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
}

// 1. Launch Backend on Port 5000
const backend = spawn(process.execPath, ['server.js'], {
  cwd: backendDir,
  env: { ...process.env, PORT: '5000', STANDALONE_API: 'true' },
  stdio: 'pipe',
});

// 2. Launch Frontend Vite on Port 3000
const frontend = spawn(process.execPath, [viteBin, '--host', '0.0.0.0', '--port', '3000'], {
  cwd: frontendDir,
  env: { ...process.env, PORT: '3000' },
  stdio: 'pipe',
});

function pipeOutput(stream, prefix, color) {
  if (!stream) return;
  stream.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      if (line.trim()) {
        console.log(`${color}${prefix}\x1b[0m ${line}`);
      }
    }
  });
}

pipeOutput(backend.stdout, '[Backend]', '\x1b[32m');
pipeOutput(backend.stderr, '[Backend]', '\x1b[33m');
pipeOutput(frontend.stdout, '[Frontend]', '\x1b[35m');
pipeOutput(frontend.stderr, '[Frontend]', '\x1b[33m');

function cleanup() {
  console.log('\nGracefully shutting down dev servers...');
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', backend.pid, '/f', '/t']);
      spawn('taskkill', ['/pid', frontend.pid, '/f', '/t']);
    } else {
      backend.kill('SIGTERM');
      frontend.kill('SIGTERM');
    }
  } catch (_e) {
    // Ignore shutdown errors
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
