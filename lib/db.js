import { Pool } from 'pg';

const g = globalThis;
const pool = g.__scPool || (g.__scPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  idleTimeoutMillis: 10000,
}));

export async function q(text, params = []) {
  const { rows } = await pool.query(text, params);
  return rows;
}
export async function one(text, params = []) {
  return (await q(text, params))[0] ?? null;
}
