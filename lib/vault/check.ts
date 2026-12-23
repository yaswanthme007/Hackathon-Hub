/* Checks vault rows against sources that welcome programs: Devpost's hackathon list, YouTube's oEmbed, GitHub, and official
 * announcements. Devpost's gallery and project pages refuse automated reads, so a win taken from there is never called confirmed here. */
import type { Verified } from './types';

export type SeedRow = Record<string, unknown> & { uid?: string; project?: string; hackathon?: string; hackathon_url?: string; url?: string; github?: string; video?: string };
export type HackathonCheck = { origin: string; id: number | null; title: string; winnersAnnounced: boolean };
export type LinkCheck = { url: string; status: number; title?: string };
export type PageCheck = { url: string; status: number; text: string };
export type CheckInput = {
  hackathons: Map<string, HackathonCheck>;
  videos: Map<string, LinkCheck>;
  repos: Map<string, LinkCheck>;
  pages: Map<string, PageCheck>;
};
export type RowCheck = { verified: Verified; hackathon: 'confirmed' | 'id_differs' | 'not_found' | 'none'; video: LinkState; repo: LinkState; nameInVideo: boolean };
export type LinkState = 'live' | 'gone' | 'unread' | 'none';

const norm = (s: unknown) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function youtubeId(raw: unknown): string | null {
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(String(raw ?? ''));
  return m ? m[1] : null;
}
export function githubRepo(raw: unknown): string | null {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([\w.-]+)/i.exec(String(raw ?? '').trim());
  if (!m || ['orgs', 'users', 'topics', 'features', 'marketplace', 'sponsors', 'apps', 'settings'].includes(m[1].toLowerCase())) return null;
  const name = m[2].replace(/\.git$/i, '');
  return name && name !== '.' && name !== '..' ? `${m[1]}/${name}` : null;
}
export function devpostOrigin(raw: unknown): string | null {
  const m = /^https?:\/\/([a-z0-9-]+)\.devpost\.com(?:[/?#]|$)/i.exec(String(raw ?? ''));
  return m && m[1].toLowerCase() !== 'www' ? `https://${m[1].toLowerCase()}.devpost.com` : null;
}

/** Short everyday names ("Echo") appear anywhere by chance, so they must stand as whole words. */
export function names(text: string, project: unknown): boolean {
  const p = norm(project);
  if (p.length < 2) return false;
  if (` ${norm(text)} `.includes(` ${p} `)) return true;
  const lead = norm(String(project).split(/\s*[:–—|(]\s*|\s+-\s+/)[0]); // "CuidAgent — agentic care companion"
  return lead.length >= 4 && lead !== p && ` ${norm(text)} `.includes(` ${lead} `);
}

const state = (c: LinkCheck | undefined, has: boolean): LinkState =>
  !has ? 'none' : c?.status === 200 ? 'live' : c && [400, 401, 403, 404, 410, 451].includes(c.status) ? 'gone' : 'unread';

export function checkRow(row: SeedRow, i: CheckInput): RowCheck {
  const vid = youtubeId(row.video);
  const repoName = githubRepo(row.github);
  const v = vid ? i.videos.get(vid) : undefined;
  const video = state(v, !!vid);
  const repo = state(repoName ? i.repos.get(repoName) : undefined, !!repoName);
  const origin = devpostOrigin(row.hackathon_url);
  const h = origin ? i.hackathons.get(origin) : undefined;
  const id = Number(/^dp-(\d+)-/.exec(String(row.uid))?.[1]) || null;
  const hackathon = !origin ? 'none' : !h ? 'not_found' : id && h.id && id !== h.id ? 'id_differs' : 'confirmed';
  const page = i.pages.get(String(row.url ?? ''));
  const announced = page?.status === 200 && names(page.text, row.project);
  const nameInVideo = v?.status === 200 && names(v.title ?? '', row.project);
  // a private or closed-embed video still exists, so only a live link counts and a dead one is never held against the win
  const verified: Verified = announced ? 'announcement' : hackathon === 'confirmed' && (video === 'live' || repo === 'live') ? 'project' : 'unconfirmed';
  return { verified, hackathon, video, repo, nameInVideo };
}
