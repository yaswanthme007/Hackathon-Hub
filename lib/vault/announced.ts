/* Winners read from announcements: the hand-kept list in data/announced-winners.txt, and DEV challenge posts. No network here. */
import type { RawVaultRecord } from './clean';

export type AnnouncedRow = RawVaultRecord & { uid: string; project: string; url: string; announcement: string; story: string | null };

const DOMAINS: [string, RegExp][] = [
  ['Disaster & Public Safety', /\b(disaster|earthquake|flood|wildfire|emergenc|evacuat|seismic|hazard)/i],
  ['Cybersecurity & Identity', /\b(cyber|phishing|vulnerabilit|malware|threat|fraud|scam|encryption|security|authoriz|authentic|privacy|cloned voice)/i],
  ['Health & Accessibility', /\b(health|medic|patient|doctor|hospital|clinic|therap|disab|accessib|blind|deaf|braille|autis|dementia|alzheimer|cancer|tubercul|fitness|workout|sign language|visually impaired|impaired speech|stress|blood|transplant|menstrual|sanitary)/i],
  ['Climate, Sustainability & Agriculture', /\b(climate|carbon|sustainab|recycl|farm|crop|emission|wildlife|food waste|pollution|litter|beach|forest|water|landsat|penguin)/i],
  ['Education & Learning', /\b(learn|teach|student|educat|tutor|classroom|quiz|flashcard|school|course|lesson|study|revision|children)/i],
  ['Fintech & Payments', /\b(financ|payment|bank|invest|crypto|blockchain|wallet|loan|budget|trading|invoice|tariff|money|stock exchange)/i],
  ['Commerce & Retail', /\b(shop|retail|e-?commerce|store|seller|sell online|restaurant|marketplace|craft)/i],
  ['Games & Entertainment', /\b(game|puzzle|music|movie|film|story|trivia|arcade|sport|football|puppet|anime|karaoke)/i],
  ['Mobility, IoT & Hardware', /\b(iot|sensor|raspberry|arduino|robot|drone|vehicle|traffic|transit|bus|forklift|hardware|satellite|spacecraft|space)\b/i],
  ['Developer Tools & DevOps', /\b(developer|devops|github|code review|repositor|deploy|debug|kubernetes|\bapi\b|\bcli\b|sdk|pull request|open[- ]source|terminal|source code)/i],
  ['Social Good & Community', /\b(communit|volunteer|nonprofit|charit|donat|refugee|immigration|civic|citizen|government)/i],
  ['Productivity & Enterprise', /\b(productiv|workflow|meeting|email|calendar|enterprise|team|document|task|automat|assistant|hiring|compliance|staff|employee|report)/i],
];
const AI = /\b(ai|artificial intelligence|machine learning|llms?|gpt[-\w.]*|openai|gemini|gemma|claude|opus|llama|bedrock|tensorflow|langchain|agents?|agentic|computer vision|neural|copilot|chatbot|rag|medgemma|yolo)\b/i;
export const guessDomain = (text: string) => DOMAINS.find(([, re]) => re.test(text))?.[0] ?? 'General / Other';
/** Topics a longer text is really about: at least two different words of the topic, strongest first. */
export function topicsOf(text: string, max = 3): string[] {
  return DOMAINS.map(([name, re]) => [name, new Set([...text.matchAll(new RegExp(re.source, 'gi'))].map((m) => m[0].toLowerCase()).filter((w) => !SMALL_PRINT.has(w))).size] as const)
    .filter(([name, n]) => n >= 2 && !BROAD.has(name)).sort((a, b) => b[1] - a[1]).slice(0, max).map(([name]) => name);
}
/** Fees, prizes, rules and venue notes use these. */
const SMALL_PRINT = new Set(['payment', 'money', 'budget', 'privacy', 'security', 'authentic', 'water', 'stress', 'space', 'store', 'story', 'film', 'music', 'health', 'traffic', 'emergenc']);
/** Every student hackathon page speaks of students, teams and communities, so these say nothing on their own. */
const BROAD = new Set(['Education & Learning', 'Productivity & Enterprise', 'Social Good & Community', 'Developer Tools & DevOps']);
export const usesAi = (text: string) => (AI.test(text) ? 'Yes' : 'No');

const PLACE: [RegExp, string][] = [
  [/\bsecond place\b|\b2nd place\b/i, '2nd'], [/\bthird place\b|\b3rd place\b/i, '3rd'],
  [/\bfirst place\b|\b1st place\b|\bbest overall\b|\boverall (?:prompt )?winner\b/i, '1st'],
];
/** Whole-event places are "overall"; a place inside a track is a track place. */
export function awardOf(label: string): { place: string; track: string; category: string } {
  const place = PLACE.find(([re]) => re.test(label))?.[1] ?? '';
  const track = /,\s*(.+?)\s*track$/i.exec(label)?.[1] ?? '';
  return { place, track, category: !place ? 'Other winner' : track ? 'Track top 3' : 'Overall top 3' };
}

export const slugify = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);

type Fields = { company: string; hackathon: string; year: number; announcement: string; project: string; award: string; tagline: string; team: string[]; github: string; video: string; page: string; tags: string[]; story: string | null };
export function toRow(f: Fields): AnnouncedRow {
  const text = `${f.project} ${f.tagline} ${f.tags.join(' ')}`;
  return {
    uid: `an-${slugify(f.hackathon)}-${slugify(f.project)}`, source: 'Official announcement', company: f.company, hackathon: f.hackathon, year: f.year,
    hackathon_url: '', hackathon_dates: '', themes: [], ...awardOf(f.award), prize_label: f.award, prizes: f.award, domain: guessDomain(text), uses_ai: usesAi(`${text} ${f.hackathon}`),
    project: f.project, tagline: f.tagline, team: f.team, team_size: f.team[0]?.startsWith('Team ') ? null : f.team.length || null, tags: f.tags,
    url: f.page || f.announcement, announcement: f.announcement, github: f.github, demo: '', video: f.video, story: f.story,
  };
}

/** Reads the hand-kept list. A malformed line stops the import with its number, so nothing is dropped silently. */
export function parseAnnounced(text: string): AnnouncedRow[] {
  const out: AnnouncedRow[] = [];
  let ev: { company: string; hackathon: string; year: number; announcement: string } | null = null;
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const c = line.replace(/^@\s*/, '').split('|').map((x) => x.trim());
    const bad = (why: string) => { throw new Error(`announced-winners.txt line ${i + 1}: ${why}`); };
    if (line.startsWith('@')) {
      if (c.length !== 4 || !/^\d{4}$/.test(c[2]) || !/^https:/.test(c[3])) bad('an event needs company | name | year | https address');
      ev = { company: c[0], hackathon: c[1], year: Number(c[2]), announcement: c[3] };
      return;
    }
    if (!ev) return bad('a project before any event');
    if (c.length !== 7) bad(`expected 7 columns, found ${c.length}`);
    if (!c[0] || !c[1] || !c[2]) bad('project, award and description are required');
    out.push(toRow({ ...ev, project: c[0], award: c[1], tagline: c[2], team: c[3].startsWith('~') ? [`Team from ${c[3].slice(1).trim()}`] : c[3] ? c[3].split(',').map((x) => x.trim()) : [], github: c[4], video: c[5], page: c[6], tags: [], story: null }));
  });
  return out;
}

export type DevEntry = { path: string; award: string };
/** Winning posts linked from a DEV challenge announcement, with the award each sits under. */
export function parseDevWinners(markdown: string): DevEntry[] {
  const out: DevEntry[] = [];
  let heads: { level: number; text: string }[] = []; // headings above the current line, outermost first
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    const hash = /^(#{1,5})\s+(.+)$/.exec(line);
    const bold = hash ? null : /^\*\*([^*]+?):?\*\*:?$/.exec(line);
    if (hash || bold) {
      const level = hash ? hash[1].length : 6;
      const text = (hash ? hash[2] : bold![1]).replace(/[*_`]/g, '').replace(/^[^\p{L}\p{N}"']+/u, '').trim();
      if (hash && out.length && /^(what.?s next|thank|a (?:huge )?thank|prizes|about|join|next up)/i.test(text)) break;
      if (/will receive$/i.test(text)) continue;
      heads = [...heads.filter((h) => h.level < level), { level, text }];
      continue;
    }
    const m = /\{%\s*(?:embed|link|post)\s+(?:https?:\/\/dev\.to\/)?([\w-]+\/[\w-]+)\/?\s*%\}/.exec(line);
    if (!m || m[1].startsWith('devteam/') || out.some((o) => o.path === m[1])) continue;
    out.push({ path: m[1], award: devAward(heads) });
  }
  return out;
}

function devAward(heads: { level: number; text: string }[]): string {
  const up = [...heads].reverse();
  if (up.some((h) => /honou?rable/i.test(h.text))) return 'Honorable mention';
  if (up.some((h) => /runner/i.test(h.text))) return 'Runner-up';
  const category = up[0]?.level === 6 && /^(.{3,60}?):\s*@/.exec(up[0].text); // "Search No More: @someone"
  if (category) return `${category[1]} category`;
  const named = up.find((h) => /winner|prize|best/i.test(h.text) && !/^our winners?$|^prompt winners$|winner #\d/i.test(h.text));
  if (named && named.text.length > 70) return /grand prize/i.test(named.text) ? 'Grand prize winner' : 'Winner'; // a sentence, not a prize name
  return (named?.text ?? 'Winner').replace(/^our /i, '').replace(/\bwinners\b/i, 'winner').slice(0, 100);
}

/** "Congrats to the Redis AI Challenge Winners!" names the event it is about. */
export const eventName = (title: string): string => title
  .replace(/^congrat\w*\s+to\s+(?:the\s+)?(?:our\s+|latest\s+)?/i, '').replace(/^(?:the\s+)?winners?\s+of\s+(?:the\s+|our\s+)?/i, '').replace(/^announcing:?\s*/i, '')
  .replace(/,?\s*(?:winners?(?:, announced)?|announced)?!*\s*$/i, '').replace(/\s+presented by .+$/i, '').replace(/^["“](.+)["”]$/, '$1').replace(/^the /i, '').trim();

const SKIP_TITLE = /^(submission|untitled)$|\b(hackathon|challenge|submission|contest)\b|^(?:on|with|by) /i;
/** DEV titles carry the challenge's name and a slogan; keep the part that names the project. '' when it names only the event. */
export function devTitle(title: string): string {
  const t = title.replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D/gu, '').replace(/^\s*\[[^\]]+\]\s*/, '').replace(/\s+/g, ' ').trim();
  const parts = t.split(/\s+[–—|-]\s+|:\s+/).map((p) => p.replace(/^(?:introducing|meet)\s+/i, '').trim());
  for (const p of parts) {
    const name = /^([^,]{3,30}), (?:an?|the) /i.exec(p)?.[1] ?? p; // "Auty, a bot designed to ..."
    if (name.length >= (parts.length > 1 ? 3 : 2) && name.length <= 90 && !SKIP_TITLE.test(name)) return name;
  }
  const aside = /\(\s*([^()]{3,60}?)\s*\)/.exec(t)?.[1];
  if (aside && /hackathon|challenge/i.test(t) && !SKIP_TITLE.test(aside)) return aside;
  return /^[^a-z]*(?:\w+ ){0,4}(?:\+ )?(?:DEV )?(?:hackathon|challenge)(?: \d{4})?(?: on DEV)?$/i.test(t) ? '' : t.slice(0, 120);
}

export type DevArticle = { title: string; url: string; path?: string; description?: string; tags?: string[]; tag_list?: string[] | string; body_markdown?: string; user?: { name?: string } };

const NOISE = /^(?:this (?:is|post is)|\*?this is) (?:a |my |our )?submission|^(?:hi|hey|hello)\b|submission for|^table of contents|^overview|^https?:|^!?\[|^note:|^try it out|^if you have any|^check\s?out the|^submissions are due|^visit site|^hosted at|^---|^\W*participants:|^\W*winner of|challenge submission$/i;
/** First sentence of the write-up that says something, as a short excerpt. */
export function devTagline(markdown: string): string {
  const text = markdown.replace(/\r/g, '')
    .replace(/^\s*---\n[\s\S]*?\n---/, '').replace(/^\s*\[[^\]]+\]:\s.*$/gm, '').replace(/```[\s\S]*?```/g, '').replace(/\{%[^%]*%\}/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  for (const block of text.split(/\n\s*\n|\n(?=#)/)) {
    const p = block.split('\n').filter((l) => !/^\s*(#|>|[-*+]\s|\d+\.\s|\|)/.test(l)).join(' ').replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim();
    if (p.length < 40 || NOISE.test(p)) continue;
    const sentence = /^.{40,200}?[.!?](?=\s|$)/.exec(p)?.[0] ?? p;
    return sentence.length <= 200 ? sentence : `${sentence.slice(0, 197).replace(/\s+\S*$/, '')}…`;
  }
  return '';
}

const REPO = /https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9-]+\/[\w.-]+/;
export function devRow(a: DevArticle, ev: { company: string; hackathon: string; year: number; announcement: string }, award: string): AnnouncedRow | null {
  const body = a.body_markdown ?? '';
  const project = devTitle(a.title);
  const tagline = devTagline(body);
  if (!project || !tagline) return null;
  const tag = /\{%\s*github\s+(?:https?:\/\/github\.com\/)?([\w-]+\/[\w.-]+)/i.exec(body)?.[1];
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/|\{%\s*youtube\s+)([\w-]{11})/.exec(body)?.[1];
  const tags = (Array.isArray(a.tags) ? a.tags : Array.isArray(a.tag_list) ? a.tag_list : []).filter((t) => !/challenge|hack|^dev|showdev|submission/i.test(t));
  const row = toRow({ ...ev, project, award, tagline, team: a.user?.name ? [a.user.name] : [], github: tag ? `https://github.com/${tag}` : (REPO.exec(body)?.[0].replace(/[.]+$/, '') ?? ''), video: yt ? `https://www.youtube.com/watch?v=${yt}` : '', page: a.url, tags, story: null });
  return { ...row, place: '', track: '', category: 'Other winner' }; // several posts can share one prize, so no numbered place
}
