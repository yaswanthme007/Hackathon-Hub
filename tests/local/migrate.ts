import { readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { PG_BASE } from './proxy';

/** Applies every drizzle migration, in journal order, to a fresh local database. */
export async function migrateFresh(dbName: string) {
  const dir = path.resolve(process.cwd(), 'drizzle');
  const journal = JSON.parse(readFileSync(path.join(dir, 'meta/_journal.json'), 'utf8')) as { entries: { tag: string }[] };
  const c = new pg.Client({ connectionString: `${PG_BASE}/${dbName}` });
  await c.connect();
  try {
    for (const e of journal.entries) {
      const sql = readFileSync(path.join(dir, `${e.tag}.sql`), 'utf8');
      for (const stmt of sql.split('--> statement-breakpoint')) if (stmt.trim()) await c.query(stmt);
    }
  } finally {
    await c.end();
  }
}

export async function admin<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: `${PG_BASE}/postgres` });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}
