import 'dotenv/config';
import { readFile, access, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pool } from './client.js';

try {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');

  const migrationDirs = [
    resolve(process.cwd(), 'database/migrations'),
    resolve(process.cwd(), '../database/migrations'),
  ];
  let migrationDir: string | undefined;
  for (const directory of migrationDirs) {
    try { await access(directory); migrationDir = directory; break; } catch {}
  }
  if (!migrationDir) throw new Error('Cannot find database/migrations. Run the migration from the project or backend directory.');

  const files = (await readdir(migrationDir)).filter(name => /^\d{4}_.*\.sql$/.test(name)).sort();
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    const existing = await pool.query('SELECT 1 FROM schema_migrations WHERE version=$1', [version]);
    if (existing.rowCount) {
      console.log(`Database migration ${version} already applied.`);
      continue;
    }

    const sql = await readFile(resolve(migrationDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(version) VALUES($1)', [version]);
      await client.query('COMMIT');
      console.log(`Database migration ${version} applied.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
} catch (error) {
  console.error('Migration failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
