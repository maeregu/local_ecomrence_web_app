import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool } from './index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const schema = await readFile(join(__dirname, 'schema.sql'), 'utf8');

for (let attempt = 1; attempt <= 12; attempt += 1) {
  try {
    await pool.query(schema);
    break;
  } catch (error) {
    if (attempt === 12 || error.code !== '57P03') throw error;
    console.log(`Database is still starting, retrying migration (${attempt}/12)...`);
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
}
await pool.end();
console.log('Database schema migrated.');
