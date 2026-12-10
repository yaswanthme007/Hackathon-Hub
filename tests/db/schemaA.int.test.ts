import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { neon } from '@neondatabase/serverless';

const url = process.env.TEST_DATABASE_URL;
const unsafe = !!url && (url === process.env.DATABASE_URL || url === process.env.DATABASE_URL_UNPOOLED);

describe.skipIf(!url)('db schema A (milestones, notifications, winners)', () => {
  if (unsafe) throw new Error('TEST_DATABASE_URL equals a production URL; refusing to run');
  const sql = neon(url!);
  const uid = 'schemaA-user';

  async function clean() {
    await sql`delete from listings`;
    await sql`delete from past_projects`;
    await sql`delete from "user" where id = ${uid}`;
  }
  beforeAll(clean);
  afterEach(clean);

  async function seed() {
    await sql`insert into "user" (id, email) values (${uid}, 'a@test.local')`;
    const l = await sql`insert into listings (source, external_id, url, title) values ('unstop','a1','https://a','Alpha') returning id`;
    return l[0].id as string;
  }

  it('creates all new tables', async () => {
    const rows = await sql`select table_name from information_schema.tables where table_schema='public'`;
    const names = rows.map((r) => r.table_name);
    for (const t of [
      'milestones', 'user_milestone_done', 'notification_prefs', 'push_subscriptions',
      'notifications', 'api_tokens', 'past_projects', 'ps_matches', 'match_requests',
    ])
      expect(names).toContain(t);
  });

  it('inserts one row per table and applies defaults', async () => {
    const lid = await seed();
    const m = await sql`insert into milestones (listing_id, kind, name, due_at, origin, external_key)
      values (${lid}, 'registration', 'Reg closes', now() + interval '1 day', 'scraped', 'r1') returning id, is_estimated`;
    expect(m[0].is_estimated).toBe(false);
    await sql`insert into user_milestone_done (user_id, milestone_id) values (${uid}, ${m[0].id})`;
    await sql`insert into listing_changes (listing_id, milestone_id, field, kind) values (${lid}, ${m[0].id}, 'due_at', 'deadline_moved')`;
    await sql`insert into notification_prefs (user_id) values (${uid})`;
    const p = await sql`select tz, offsets_min, push, email, email_mode, digest_hour, quiet_start from notification_prefs where user_id=${uid}`;
    expect(p[0]).toMatchObject({ tz: 'Asia/Kolkata', offsets_min: [4320, 1440, 180], push: true, email: false, email_mode: 'important', digest_hour: 8, quiet_start: null });
    await sql`insert into push_subscriptions (endpoint, p256dh, auth, user_id) values ('https://push/1','k','a',${uid})`;
    await sql`insert into notifications (user_id, listing_id, milestone_id, type, channel, dedupe_key, title, body, url, send_after, due_at_snapshot)
      values (${uid}, ${lid}, ${m[0].id}, 'reminder', 'push', 'k1', 't', 'b', '/x', now(), now())`;
    await sql`insert into api_tokens (user_id, name, token_hash) values (${uid}, 'nofi', 'h1')`;
    await sql`insert into match_requests (user_id) values (${uid})`;
    const pp = await sql`insert into past_projects (uid, origin, title, tagline, hackathon_name, tags) values ('p1','vault','Quantum Widget','Fast widgets','Hack X', array['ai']) returning id`;
    await sql`insert into ps_matches (listing_id, past_project_id, score, rank) values (${lid}, ${pp[0].id}, 0.5, 1)`;
    const s = await sql`select title from past_projects where search @@ websearch_to_tsquery('english','quantum')`;
    expect(s.map((r) => r.title)).toEqual(['Quantum Widget']);
  });

  it('notifications.dedupe_key is unique', async () => {
    const lid = await seed();
    const ins = () => sql`insert into notifications (user_id, listing_id, type, channel, dedupe_key, title, body, url, send_after)
      values (${uid}, ${lid}, 'reminder', 'inbox', 'dup', 't', 'b', '/x', now())`;
    await ins();
    await expect(ins()).rejects.toMatchObject({ code: '23505' });
  });

  it('milestones unique (listing_id, external_key) but multiple null keys allowed', async () => {
    const lid = await seed();
    const ins = (k: string | null) => sql`insert into milestones (listing_id, user_id, kind, name, due_at, origin, external_key)
      values (${lid}, ${uid}, 'other', 'n', now(), 'user', ${k})`;
    await ins(null);
    await ins(null);
    await ins('k');
    await expect(ins('k')).rejects.toMatchObject({ code: '23505' });
  });

  it('ps_matches unique (listing_id, past_project_id)', async () => {
    const lid = await seed();
    const pp = await sql`insert into past_projects (uid, origin, title) values ('p2','user','T') returning id`;
    const ins = () => sql`insert into ps_matches (listing_id, past_project_id, score, rank) values (${lid}, ${pp[0].id}, 1, 1)`;
    await ins();
    await expect(ins()).rejects.toMatchObject({ code: '23505' });
  });
});
