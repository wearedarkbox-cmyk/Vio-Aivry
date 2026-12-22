const { spawn } = require('child_process');
const path = require('path');

const uiPort = process.env.PORT || '3000';
const backendPort = process.env.BACKEND_PORT || '3002';

const backend = spawn('node', [path.join(__dirname, 'backend', 'server.js')], {
  cwd: path.join(__dirname, 'backend'),
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: backendPort,
    HOSTNAME: '127.0.0.1',
  },
});

const ui = spawn('node', [path.join(__dirname, 'ui', 'server.js')], {
  cwd: path.join(__dirname, 'ui'),
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: uiPort,
    HOSTNAME: process.env.HOSTNAME || '0.0.0.0',
    VIO_BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  },
});

function shutdown(signal) {
  backend.kill(signal);
  ui.kill(signal);
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

backend.on('exit', (code) => {
  console.error(`[start-all] backend exited with code ${code}`);
  ui.kill('SIGTERM');
  process.exit(code ?? 1);
});

ui.on('exit', (code) => {
  console.error(`[start-all] ui exited with code ${code}`);
  backend.kill('SIGTERM');
  process.exit(code ?? 1);
});
