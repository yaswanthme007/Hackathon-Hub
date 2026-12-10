import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  cleanVault, cleanVaultRecord, prunePlan, normalizeCompany, parseHackathonDates, safeLink, isSuspectFirst, type RawVaultRecord,
} from '@/lib/vault/clean';
import sample from './__fixtures__/vault-sample.json';

const raws = sample as RawVaultRecord[];
const byUid = (uid: string) => raws.find((r) => r.uid === uid)!;

describe('cleanVaultRecord', () => {
  it('maps fields, place to int, empty to null', () => {
    const r = cleanVaultRecord(byUid('dp-29812-asksafe-home'))!;
    expect(r).toMatchObject({ uid: 'dp-29812-asksafe-home', origin: 'vault', place: 1, suspectPlace: false, usesAi: expect.any(Boolean) });
    expect(r.sourceUrl).toMatch(/^https?:/);
    const none = cleanVaultRecord(byUid('dp-24928-ai-flashcard-maker'))!;
    expect(none.place).toBeNull();
    expect(none.prizeLabel).toBeNull();
    expect(none.team).toEqual(['Lena Li', 'Katie Yang', 'Corrine Wu', 'Yuanqi Zhang', 'Liam Deng']);
    expect(none.title).toBe('AI Flashcard Maker');
  });

  it('flags "First N eligible submissions" 1sts as suspect, not real 1sts', () => {
    expect(cleanVaultRecord(byUid('dp-11763-al-o6w2m8'))!.suspectPlace).toBe(true);
    expect(cleanVaultRecord(byUid('dp-17765-2d-snake-game'))!.suspectPlace).toBe(true);
    expect(isSuspectFirst(2, 'First 50 eligible submissions')).toBe(false);
    expect(isSuspectFirst(1, 'Best First-Time Builder')).toBe(false);
  });

  it('truncates tagline to 280 and keeps only http(s) links', () => {
    const r = cleanVaultRecord({ uid: 'x', project: 'P', tagline: 'a'.repeat(400), github: 'javascript:alert(1)', demo: 'not a url', video: 'https://www.youtube.com/watch?v=playlist', url: 'https://ok.example/p' })!;
    expect(r.tagline).toHaveLength(280);
    expect(r.github).toBeNull();
    expect(r.demo).toBeNull();
    expect(r.video).toBeNull();
    expect(r.sourceUrl).toBe('https://ok.example/p');
    expect(safeLink('ftp://x.y/z')).toBeNull();
  });

  it('drops records with no uid or title', () => {
    expect(cleanVaultRecord({ project: 'x' })).toBeNull();
    expect(cleanVaultRecord({ uid: 'x', project: '  ' })).toBeNull();
  });
});

describe('normalizeCompany', () => {
  it('collapses variants to the primary company', () => {
    expect(normalizeCompany('Amazon (Kiro)')).toBe('Amazon');
    expect(normalizeCompany('Amazon (AWS) + Cockroach Labs')).toBe('Amazon');
    expect(normalizeCompany('Dell + NVIDIA')).toBe('Dell');
    expect(normalizeCompany('Square (Block)')).toBe('Square');
    expect(normalizeCompany('  Google  ')).toBe('Google');
    expect(normalizeCompany('')).toBeNull();
    expect(cleanVaultRecord(byUid('dp-21542-ai-teaching-assistant'))!.company).toBe('Dell');
  });
});

describe('parseHackathonDates', () => {
  it('parses the vault formats', () => {
    expect(parseHackathonDates('May 19 - Jul 21, 2025')).toEqual({ start: '2025-05-19', end: '2025-07-21' });
    expect(parseHackathonDates('Jun 03 - 30, 2025')).toEqual({ start: '2025-06-03', end: '2025-06-30' });
    expect(parseHackathonDates('Nov 01, 2024 - Jan 14, 2025')).toEqual({ start: '2024-11-01', end: '2025-01-14' });
    expect(parseHackathonDates('Nov 27 - Feb 26, 2019')).toEqual({ start: '2018-11-27', end: '2019-02-26' });
    expect(parseHackathonDates('')).toBeNull();
    expect(parseHackathonDates('TBA')).toBeNull();
  });
});

describe('cleanVault (fixture)', () => {
  const out = cleanVault(raws);
  it('drops dupes by (project, team), keeping the better-placed copy', () => {
    expect(raws).toHaveLength(15);
    expect(out.dropped).toBe(3);
    expect(out.rows).toHaveLength(12);
    const uids = out.rows.map((r) => r.uid);
    expect(uids).toContain('dp-22318-daryaft'); // 1st beats unplaced
    expect(uids).not.toContain('dp-25024-daryaft');
    expect(uids).toContain('dp-20856-pixie-ai-dw8l0h'); // 2nd beats unplaced
    expect(uids).toContain('dp-8236-justicebot'); // tie on place and richness keeps first
    expect(uids).not.toContain('dp-6293-justicebot');
  });
  it('breaks place ties by richer record, then first seen', () => {
    const base = { project: 'Twin', team: 'A B', place: '' };
    const poor = { ...base, uid: 'poor' };
    const rich = { ...base, uid: 'rich', github: 'https://github.com/a/b', video: 'https://youtu.be/x' };
    expect(cleanVault([poor, rich]).rows.map((r) => r.uid)).toEqual(['rich']);
    expect(cleanVault([rich, poor]).rows.map((r) => r.uid)).toEqual(['rich']);
    expect(cleanVault([poor, { ...poor, uid: 'poor2' }]).rows.map((r) => r.uid)).toEqual(['poor']);
  });
  it('counts suspect 1sts among kept rows', () => {
    expect(out.suspect).toBe(2);
  });
  it('is idempotent on uid', () => {
    expect(new Set(out.rows.map((r) => r.uid)).size).toBe(out.rows.length);
  });
});

const ROOT = path.resolve(__dirname, '../..');
describe('prunePlan', () => {
  it('guards empty and shrinking sets', () => {
    expect(prunePlan(0, 3177)).toBe('empty');
    expect(prunePlan(0, 3177, true)).toBe('empty');
    expect(prunePlan(0, 0)).toBe('empty');
    expect(prunePlan(1000, 3177)).toBe('shrink');
    expect(prunePlan(1000, 3177, true)).toBe('ok');
    expect(prunePlan(3177, 3177)).toBe('ok');
    expect(prunePlan(3177, 0)).toBe('ok');
  });
});

const FULL = [process.env.VAULT_SEED_PATH, path.join(ROOT, '..', 'hackvault', 'data', 'projects_seed.json'), path.join(ROOT, '..', '..', 'hackvault', 'data', 'projects_seed.json')]
  .filter((p): p is string => !!p)
  .find((p) => existsSync(p)) ?? '';
describe.skipIf(!FULL)('cleanVault (full HackVault file)', () => {
  it('reproduces the ANALYSIS.md counts', () => {
    const all = JSON.parse(readFileSync(FULL, 'utf8').replace(/^\uFEFF/, '')) as RawVaultRecord[];
    const out = cleanVault(all);
    expect(all).toHaveLength(3183);
    expect(out.suspect).toBe(98);
    expect(out.dropped).toBe(6); // ANALYSIS.md says 7 pairs; see task-B1-report.md
    expect(out.rows).toHaveLength(3177);
    expect(new Set(out.rows.map((r) => r.uid)).size).toBe(out.rows.length);
    expect(out.rows.every((r) => r.team!.length === 0 || r.team!.every(Boolean))).toBe(true);
  });
});
