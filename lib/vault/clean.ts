/*
 * HackVault cleaning rules. The vault's app.py (clean_record) only fills defaults; the data-quality rules
 * live in hackvault/ANALYSIS.md ("Data quality"), so they are implemented here from that description:
 *  - suspect 1st: place "1st" on a track named "First N eligible submissions" (participation prize)
 *  - dupes: same (project, team) pair, placeholder titles with no team are not treated as dupes
 *  - company: variants such as "Amazon (Kiro)" / "Dell + NVIDIA" collapse to the primary company
 *  - hackathon_dates: "May 19 - Jul 21, 2025" style strings parsed to a start/end date
 */
import type { pastProjects } from '@/lib/db/schema';
import type { Verified } from './types';

export type NewPastProject = typeof pastProjects.$inferInsert;

export type RawVaultRecord = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const orNull = (s: string): string | null => (s ? s : null);

/** http(s) links only; anything else (or unparsable) becomes null. */
export function safeLink(raw: unknown): string | null {
  const s = str(raw);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Placeholder video links the vault shipped (e.g. youtube watch?v=playlist). */
function safeVideo(raw: unknown): string | null {
  const l = safeLink(raw);
  if (!l) return null;
  return /[?&]v=playlist$/i.test(l) ? null : l;
}

export function placeToInt(raw: unknown): number | null {
  const m = /^(\d+)(st|nd|rd|th)?$/i.exec(str(raw));
  return m ? Number(m[1]) : null;
}

/** "First 50 eligible submissions" style tracks are participation prizes, not real 1sts. */
export function isSuspectFirst(place: number | null, track: string): boolean {
  return place === 1 && /^first\s+\d+\b/i.test(track.trim());
}

/** Collapse company variants to the primary company: "Amazon (Kiro)" -> "Amazon", "Dell + NVIDIA" -> "Dell". */
export function normalizeCompany(raw: unknown): string | null {
  let s = str(raw).replace(/\s+/g, ' ');
  if (!s) return null;
  s = s.split(/\s+\+\s+/)[0];
  s = s.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return s || null;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** Parses "May 19 - Jul 21, 2025", "Jun 03 - 30, 2025", "Nov 01, 2024 - Jan 14, 2025" into ISO dates (UTC). */
export function parseHackathonDates(raw: unknown): { start: string; end: string } | null {
  const s = str(raw);
  const m = /^([A-Za-z]{3})[a-z]*\s+(\d{1,2})(?:,\s*(\d{4}))?\s*-\s*(?:([A-Za-z]{3})[a-z]*\s+)?(\d{1,2}),\s*(\d{4})$/.exec(s);
  if (!m) return null;
  const sm = MONTHS[m[1].toLowerCase()];
  const em = m[4] ? MONTHS[m[4].toLowerCase()] : sm;
  if (sm === undefined || em === undefined) return null;
  const endY = Number(m[6]);
  const startY = m[3] ? Number(m[3]) : sm > em ? endY - 1 : endY;
  return { start: iso(startY, sm, Number(m[2])), end: iso(endY, em, Number(m[5])) };
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

function splitTeam(v: unknown): string[] {
  if (Array.isArray(v)) return strList(v);
  return str(v).split(',').map((x) => x.trim()).filter(Boolean);
}

export function cleanVaultRecord(raw: RawVaultRecord): NewPastProject | null {
  const uid = str(raw.uid);
  const title = str(raw.project);
  if (!uid || !title) return null;
  const place = placeToInt(raw.place);
  const track = str(raw.track);
  const team = splitTeam(raw.team);
  const ai = str(raw.uses_ai).toLowerCase();
  const dates = parseHackathonDates(raw.hackathon_dates);
  const yearRaw = Number(raw.year);
  const year = Number.isInteger(yearRaw) && yearRaw > 0 ? yearRaw : dates ? Number(dates.end.slice(0, 4)) : null;
  const teamSize = Number(raw.team_size);
  return {
    uid,
    origin: 'vault',
    sourceUrl: safeLink(raw.url),
    hackathonName: orNull(str(raw.hackathon)),
    hackathonUrl: safeLink(raw.hackathon_url),
    company: normalizeCompany(raw.company),
    year,
    place,
    prizeLabel: orNull(str(raw.prize_label)),
    track: orNull(track),
    category: orNull(str(raw.category)),
    suspectPlace: isSuspectFirst(place, track),
    domain: orNull(str(raw.domain)),
    themes: strList(raw.themes),
    tags: strList(raw.tags),
    usesAi: ai === 'yes' ? true : ai === 'no' ? false : null,
    title,
    tagline: orNull(str(raw.tagline).slice(0, 280)),
    team,
    teamSize: Number.isInteger(teamSize) && teamSize > 0 ? teamSize : team.length || null,
    github: safeLink(raw.github),
    demo: safeLink(raw.demo),
    video: safeVideo(raw.video),
    award: orNull(str(raw.prizes).slice(0, 300)),
    announcement: safeLink(raw.announcement),
  };
}

/** What scripts/check-vault.ts found for a row: v = a(nnouncement), p(roject) or u(nconfirmed); 0 = that link is dead. */
export type VaultChecks = { checkedAt: string; rows: Record<string, { v: string; video?: 0; repo?: 0 }> };
const VERDICT: Record<string, Verified> = { a: 'announcement', p: 'project', u: 'unconfirmed' };

export function applyChecks(rows: NewPastProject[], checks: VaultChecks): NewPastProject[] {
  const at = new Date(`${checks.checkedAt}T00:00:00Z`);
  return rows.map((r) => {
    const c = checks.rows[r.uid];
    if (!c) return { ...r, verified: null, verifiedAt: null };
    const verified = VERDICT[c.v] ?? null;
    return { ...r, video: c.video === 0 ? null : r.video, github: c.repo === 0 ? null : r.github, verified, verifiedAt: at, announcement: verified === 'announcement' ? r.sourceUrl : r.announcement };
  });
}
/** Rows read off an announcement are confirmed by it. */
export const confirmed = (rows: NewPastProject[], checkedAt: string): NewPastProject[] =>
  rows.map((r) => ({ ...r, verified: 'announcement' as const, verifiedAt: new Date(`${checkedAt}T00:00:00Z`) }));

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Lower place number wins; no place is worst. */
const rank = (p: NewPastProject) => p.place ?? 99;
/** Tie-break: more non-empty github/demo/video/tags/team wins. */
const richness = (p: NewPastProject) =>
  [p.github, p.demo, p.video].filter(Boolean).length + ((p.tags ?? []).length ? 1 : 0) + ((p.team ?? []).length ? 1 : 0);
const better = (a: NewPastProject, b: NewPastProject) =>
  rank(a) !== rank(b) ? rank(a) < rank(b) : richness(a) > richness(b);

export function cleanVault(raws: RawVaultRecord[]): { rows: NewPastProject[]; dropped: number; suspect: number } {
  const seen = new Map<string, number>(); // dupe key -> index in rows
  const rows: NewPastProject[] = [];
  let dropped = 0;
  for (const raw of raws) {
    const r = cleanVaultRecord(raw);
    if (!r) {
      dropped++;
      continue;
    }
    const team = norm((r.team ?? []).join(' '));
    // untitled placeholders ("." / "A") with no team are distinct winners, not dupes
    if (!team && norm(r.title).length <= 2) {
      rows.push(r);
      continue;
    }
    const key = `${norm(r.title)}||${team}`;
    const at = seen.get(key);
    if (at === undefined) {
      seen.set(key, rows.length);
      rows.push(r);
      continue;
    }
    dropped++;
    if (better(r, rows[at])) rows[at] = r; // better place, then richer record, then first seen
  }
  return { rows, dropped, suspect: rows.filter((r) => r.suspectPlace).length };
}

/** Guard for seed --prune: never write/prune from an empty set, or one that would shrink the vault below 50%. */
export function prunePlan(cleanCount: number, existingCount: number, force = false): 'ok' | 'empty' | 'shrink' {
  if (cleanCount === 0) return 'empty';
  if (!force && existingCount > 0 && cleanCount < existingCount * 0.5) return 'shrink';
  return 'ok';
}
