/* Decides whether a past hackathon belongs to a listed one: the same event, an earlier edition, or the same organiser. No I/O. */

export type PastEvent = { hackathonName: string | null; hackathonUrl: string | null; company: string | null };
export type EventListing = { title: string; organizer: string | null; url: string };
export type Relation = 'same' | 'edition' | 'organiser';

/** Names an organiser is also known by. Case matters when matching, so "Meta" is not "metadata". */
const ALSO: Record<string, string[]> = {
  Amazon: ['AWS', 'Alexa', 'Kiro', 'Twitch'], Google: ['Gemini', 'Gemma', 'Flutter', 'TensorFlow', 'Android', 'Firebase'], Meta: ['Facebook'], Microsoft: ['Azure'],
  Salesforce: ['Slack', 'Tableau', 'MuleSoft', 'Heroku'], Okta: ['Auth0'], 'Alibaba Cloud': ['Alibaba', 'Qwen'], Snap: ['Snapchat'], Atlassian: ['Codegeist'],
  Baidu: ['MeDo'], 'Twitter / X': ['Twitter'], Dell: ['Dell Technologies'], Splunk: ['Cisco'], ByteDance: ['TikTok'],
};
/** Company names that are ordinary words: believed in the organiser field, not in a title. */
const ORDINARY = new Set(['Progress', 'Arm', 'Elastic', 'Refine', 'Neon', 'Stellar', 'Snap', 'Square', 'Notion', 'Ford', 'Intel', 'Canva', 'Mux', 'Sanity', 'Presage']);
const CLUB = /student (?:developer )?club|developer(?:s)? (?:student )?(?:club|group)|\bGDSC\b|\bGDG\b|student ambassador|student chapter/i;

const FILLER = new Set('the a an of for and to in with by on at your our hackathon hackathons hack hacks challenge challenges competition contest edition season round online virtual global annual series international national india event ai ml genai gen build app apps developer developers dev innovation code coding tech open world'.split(' '));

/** A series name without its year or number: "Codegeist 2021" and "Codegeist 2025" share one. */
export function seriesKey(name: string): string {
  return name.toLowerCase().replace(/[’']/g, '').replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\b\d+(?:\.\d+)?(?:st|nd|rd|th)?\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:the|edition|season|ii|iii|iv)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
const telling = (key: string) => key.split(' ').some((w) => w.length >= 4 && !FILLER.has(w));

const devpostSite = (url: string | null) => /^https?:\/\/([a-z0-9-]+)\.devpost\.com(?:[/?#]|$)/i.exec(url ?? '')?.[1].toLowerCase() ?? null;
const word = (text: string, w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text);

export function relation(l: EventListing, e: PastEvent): Relation | null {
  const site = devpostSite(l.url);
  if (site && site !== 'www' && site === devpostSite(e.hackathonUrl)) return 'same';
  const key = seriesKey(l.title);
  if (e.hackathonName && telling(key) && key === seriesKey(e.hackathonName)) return 'edition';
  const c = e.company;
  if (!c || CLUB.test(l.organizer ?? '')) return null;
  const known = [c, ...(ALSO[c] ?? [])];
  if (l.organizer && known.some((n) => word(l.organizer!, n))) return 'organiser';
  return known.some((n) => !ORDINARY.has(n) && word(l.title, n)) ? 'organiser' : null;
}
