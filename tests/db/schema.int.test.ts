import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { neon } from '@neondatabase/serverless';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);

describe.skipIf(!url)('db schema (test branch)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const sql = neon(url!);

  beforeAll(async () => {
    await sql`delete from listings`;
  });
  afterEach(async () => {
    await sql`delete from listings`;
  });

  it('creates phase-0 tables', async () => {
    const rows = await sql`select table_name from information_schema.tables where table_schema='public'`;
    const names = rows.map((r) => r.table_name);
    for (const t of [
      'user', 'account', 'session', 'verificationToken',
      'listings', 'user_listings', 'listing_changes', 'scrape_runs', 'heartbeats',
    ])
      expect(names).toContain(t);
  });

  it('listings unique (source, external_id)', async () => {
    await sql`insert into listings (source, external_id, url, title) values ('unstop','x1','https://a','A')`;
    await expect(
      sql`insert into listings (source, external_id, url, title) values ('unstop','x1','https://b','B')`,
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('search tsvector is generated', async () => {
    await sql`insert into listings (source, external_id, url, title) values ('devpost','q1','https://q','Quantum Agents Hack')`;
    const rows = await sql`select title from listings where search @@ websearch_to_tsquery('english','quantum')`;
    expect(rows.map((r) => r.title)).toEqual(['Quantum Agents Hack']);
  });
});
