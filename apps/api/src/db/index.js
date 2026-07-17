import pg from 'pg';
import '../config/loadEnv.js';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://mekelle:mekelle_password@127.0.0.1:5432/mekelle_market'
});

export async function query(text, params = []) {
  const result = await pool.query(text, params);
  return result;
}
