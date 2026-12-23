/* Runs the app against a Postgres on this machine, never Neon.
 *   npm run dev:local                 start (creates and migrates the database once)
 *   npm run dev:local -- --reset      start with an empty database
 *   npm run dev:local -- --start      serve the production build instead of the dev server
 * Needs Postgres on 127.0.0.1:55433:
 *   docker run -d --name hackhub-dev-pg -p 127.0.0.1:55433:5432 -e POSTGRES_PASSWORD=dev postgres:16-alpine */
import { spawn } from 'node:child_process';
import { admin, migrateFresh } from '../tests/local/migrate';
import { startProxy } from '../tests/local/proxy';

const DB = 'hh_dev';
const PORT = 55435; // the test suite uses 55434
const args = process.argv.slice(2);

async function main() {
  const fresh = await admin(async (c) => {
    if (args.includes('--reset')) await c.query(`drop database if exists ${DB} with (force)`);
    if ((await c.query('select 1 from pg_database where datname = $1', [DB])).rowCount) return false;
    await c.query(`create database ${DB}`);
    return true;
  });
  if (fresh) await migrateFresh(DB);
  await startProxy(PORT);
  const url = `postgresql://postgres:dev@localhost/${DB}`;
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', args.includes('--start') ? 'start' : 'dev'], {
    stdio: 'inherit',
    env: { ...process.env, LOCAL_DB_ENDPOINT: `http://127.0.0.1:${PORT}/sql`, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, AUTH_TRUST_HOST: 'true' },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
