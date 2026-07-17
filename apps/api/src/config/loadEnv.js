import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const monorepoRoot = path.join(apiRoot, '..');

const envCandidates = [
  path.join(monorepoRoot, '.env'),
  path.join(apiRoot, '.env'),
  path.join(process.cwd(), '.env')
];

let loaded = false;
for (const envPath of envCandidates) {
  if (!fs.existsSync(envPath)) continue;
  dotenv.config({ path: envPath, override: false });
  loaded = true;
}

if (!loaded && process.env.NODE_ENV !== 'production') {
  console.warn('[config] No .env file found. Copy .env.example to .env for local development.');
}

export { monorepoRoot, apiRoot };
