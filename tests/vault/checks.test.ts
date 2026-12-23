import { expect, it } from 'vitest';
import { applyChecks, cleanVault, confirmed } from '@/lib/vault/clean';
import added from '@/data/winners-added.json';
import checks from '@/data/vault-checks.json';

const row = (uid: string) => ({ uid, project: 'P ' + uid, team: uid, url: 'https://a.b/' + uid, github: 'https://github.com/a/b', video: 'https://youtu.be/dQw4w9WgXcQ', prizes: 'Best AI' });

it('checks set the verdict and take out dead links only', () => {
  const { rows } = cleanVault([row('1'), row('2'), row('3')]);
  const out = applyChecks(rows, { checkedAt: '2026-12-23', rows: { 1: { v: 'a' }, 2: { v: 'u', video: 0, repo: 0 } } });
  expect(out[0]).toMatchObject({ verified: 'announcement', announcement: 'https://a.b/1', award: 'Best AI', github: 'https://github.com/a/b' });
  expect(out[1]).toMatchObject({ verified: 'unconfirmed', github: null, video: null, announcement: null });
  expect(out[2]).toMatchObject({ verified: null, verifiedAt: null, github: 'https://github.com/a/b' });
});

it('every added winner survives cleaning and links to its announcement', () => {
  const { rows, dropped } = cleanVault(added as never[]);
  expect(dropped).toBe(0);
  expect(rows.length).toBeGreaterThan(500);
  for (const r of confirmed(rows, checks.checkedAt)) {
    expect(r.announcement, r.uid).toMatch(/^https:/);
    expect(r.tagline, r.uid).toBeTruthy();
    expect(r.year, r.uid).toBeGreaterThan(2019);
    expect(r.verified).toBe('announcement');
  }
});
