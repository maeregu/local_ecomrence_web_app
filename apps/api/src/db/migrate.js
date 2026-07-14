import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool } from './index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function runSql(filePath) {
  const sql = await readFile(filePath, 'utf8');
  await pool.query(sql);
}

for (let attempt = 1; attempt <= 12; attempt += 1) {
  try {
    await runSql(join(__dirname, 'schema.sql'));
    const migrationsDir = join(__dirname, 'migrations');
    const migrationFiles = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
    for (const file of migrationFiles) {
      await runSql(join(migrationsDir, file));
    }
    break;
  } catch (error) {
    if (attempt === 12 || error.code !== '57P03') throw error;
    console.log(`Database is still starting, retrying migration (${attempt}/12)...`);
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
}

await pool.end();
console.log('Database schema migrated.');
