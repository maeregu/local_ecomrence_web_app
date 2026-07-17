import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const apiPort = Number(process.env.API_PORT || 4000);
const apiHealthUrl = `http://127.0.0.1:${apiPort}/health`;
const dbPort = Number(process.env.POSTGRES_PORT || 5432);
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function log(message) {
  console.log(`[dev] ${message}`);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1500);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function waitForPort(port, label, attempts = 30) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (await isPortOpen(port)) {
      log(`${label} is ready on port ${port}.`);
      return true;
    }
    await wait(1000);
  }
  return false;
}

async function waitForHealth(url, attempts = 40) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) {
        log(`API health check passed (${url}).`);
        return true;
      }
    } catch {
      // retry
    }
    await wait(1000);
  }
  return false;
}

function startWorkspace(name, workspace) {
  return spawn(npmCmd, ['run', 'dev', '--workspace', workspace], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
}

async function main() {
  log('Starting Mekelle Market development stack...');

  const dbReady = await waitForPort(dbPort, 'PostgreSQL', 3);
  if (!dbReady) {
    log(`PostgreSQL is not listening on ${dbPort}. Start it with: docker compose up db -d`);
    log('Continuing anyway, but login and data features will fail until the database is running.');
  }

  const apiAlreadyRunning = await isPortOpen(apiPort);
  let apiProcess = null;

  if (apiAlreadyRunning) {
    log(`API already running on port ${apiPort}.`);
  } else {
    log('Starting API...');
    apiProcess = startWorkspace('api', 'apps/api');
    apiProcess.on('exit', (code) => {
      if (code && code !== 0) {
        console.error(`[dev] API exited with code ${code}`);
        process.exit(code);
      }
    });
  }

  const apiHealthy = await waitForHealth(apiHealthUrl);
  if (!apiHealthy) {
    console.error(`[dev] API did not become healthy at ${apiHealthUrl}.`);
    console.error('[dev] Check DATABASE_URL, run npm run db:migrate, and ensure port 4000 is free.');
    if (apiProcess) apiProcess.kill('SIGTERM');
    process.exit(1);
  }

  log('Starting web app...');
  const webProcess = startWorkspace('web', 'apps/web');

  const children = [webProcess, apiProcess].filter(Boolean);
  const shutdown = (signal) => {
    for (const child of children) {
      if (!child.killed) child.kill(signal);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  webProcess.on('exit', (code, signal) => {
    if (signal) process.exit(1);
    if (code && code !== 0) process.exit(code);
  });
}

main().catch((error) => {
  console.error('[dev] Failed to start development stack:', error);
  process.exit(1);
});
