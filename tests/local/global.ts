import { admin, migrateFresh } from './migrate';
import { startProxy } from './proxy';

export const WORKERS = 6;
const TEMPLATE = 'hh_test_template';

/** One migrated database per vitest worker, so integration files run in parallel without sharing rows. */
export default async function setup() {
  await admin(async (c) => {
    for (const n of [TEMPLATE, ...Array.from({ length: WORKERS }, (_, i) => `hh_test_${i + 1}`)])
      await c.query(`drop database if exists ${n} with (force)`);
    await c.query(`create database ${TEMPLATE}`);
  });
  await migrateFresh(TEMPLATE);
  await admin(async (c) => {
    for (let i = 1; i <= WORKERS; i++) await c.query(`create database hh_test_${i} template ${TEMPLATE}`);
  });
  const server = await startProxy();
  return () => new Promise<void>((ok) => { server.closeAllConnections(); server.close(() => ok()); });
}
