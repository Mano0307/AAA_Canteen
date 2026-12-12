import 'dotenv/config';
import { readFile,access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pool } from './client.js';
try {
 await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
 const version='0001_initial';
 const existing=await pool.query('SELECT 1 FROM schema_migrations WHERE version=$1',[version]);
 if(existing.rowCount){console.log(`Database migration ${version} already applied.`);}
 else {
  const paths=[resolve(process.cwd(),'database/migrations/0001_initial.sql'),resolve(process.cwd(),'../database/migrations/0001_initial.sql')];let migrationPath:string|undefined;for(const path of paths){try{await access(path);migrationPath=path;break;}catch{}}if(!migrationPath)throw new Error('Cannot find database/migrations/0001_initial.sql. Run the migration from the project or backend directory.');const sql=await readFile(migrationPath,'utf8');
  const client=await pool.connect();
  try { await client.query('BEGIN'); await client.query(sql); await client.query('INSERT INTO schema_migrations(version) VALUES($1)',[version]); await client.query('COMMIT'); console.log(`Database migration ${version} applied.`); }
  catch(error){await client.query('ROLLBACK');throw error;} finally{client.release();}
 }
} catch(error){console.error('Migration failed:',error);process.exitCode=1;} finally{await pool.end();}
