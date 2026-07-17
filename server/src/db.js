import pg from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export function query(text, params) {
  return pool.query(text, params);
}

export async function initSchema() {
  const schemaPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'schema.sql'
  );
  const schema = readFileSync(schemaPath, 'utf8');
  await pool.query(schema);
}
