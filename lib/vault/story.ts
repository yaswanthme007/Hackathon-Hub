/* A project's own write-up: its DEV post, or the README of its repository. Turned into plain blocks, so no markup from outside
 * is ever put on our page. Devpost pages refuse automated reads, so those open on Devpost. */
import { marked, type Token, type Tokens } from 'marked';
import { decodeEntities } from '@/lib/text/entities';
import { githubRepo } from './check';

export type Inline = { t: 'text'; v: string } | { t: 'code'; v: string } | { t: 'b'; c: Inline[] } | { t: 'i'; c: Inline[] } | { t: 'a'; href: string; c: Inline[] };
export type Block =
  | { t: 'h'; level: number; c: Inline[] } | { t: 'p'; c: Inline[] } | { t: 'code'; v: string } | { t: 'quote'; c: Block[] }
  | { t: 'list'; ordered: boolean; start?: number; items: Block[][] } | { t: 'img'; src: string; alt: string } | { t: 'table'; head: Inline[][]; rows: Inline[][][] };
export type StorySource = { label: string; page: string; urls: string[] };

export function storySource(p: { sourceUrl: string | null; github: string | null }): StorySource | null {
  const dev = /^https?:\/\/dev\.to\/([\w-]+\/[\w-]+)\/?(?:[?#]|$)/i.exec(p.sourceUrl ?? '')?.[1];
  if (dev) return { label: 'the team’s DEV post', page: `https://dev.to/${dev}`, urls: [`https://dev.to/api/articles/${dev}`] };
  const repo = githubRepo(p.github);
  if (!repo) return null;
  return { label: 'the project’s README on GitHub', page: `https://github.com/${repo}`, urls: ['README.md', 'readme.md', 'Readme.md'].map((f) => `https://raw.githubusercontent.com/${repo}/HEAD/${f}`) };
}

const MAX = 60_000;
const STARTER = /this template provides a minimal setup|this project was bootstrapped with|this is a \[?next\.js\]?.{0,60}project bootstrapped|a new flutter project/i;
type Get = (url: string) => Promise<{ status: number; text: string }>;

/** The write-up as markdown. null = there is none worth reading. undefined = the site did not answer, so ask again another time. */
export async function fetchStory(src: StorySource, get: Get): Promise<string | null | undefined> {
  for (const url of src.urls) {
    let r;
    try { r = await get(url); } catch { return undefined; }
    if (r.status === 404 || r.status === 410) continue;
    if (r.status !== 200) return undefined;
    let text = r.text;
    if (url.startsWith('https://dev.to/api/')) {
      try { text = String((JSON.parse(text) as { body_markdown?: string }).body_markdown ?? ''); } catch { return undefined; }
    }
    text = text.replace(/^\uFEFF/, '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replaceAll('\0', '').trim();
    return text.length < 200 || STARTER.test(text) ? null : text.slice(0, MAX);
  }
  return null;
}

const web = (raw: string, base: string): string | null => {
  try { const u = new URL(decodeEntities(raw.trim()), base); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null; } catch { return null; }
};
const BADGE = /shields\.io|badge|travis-ci|codecov|app\.netlify\.com\/api|visitor|komarev|herokucdn|vercel\.com\/button/i;
const picture = (src: string, alt: string, base: string): Block | null => {
  const u = web(src, base);
  return u && u.startsWith('https:') && !BADGE.test(u) ? { t: 'img', src: u.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\//, 'https://raw.githubusercontent.com/$1/'), alt: decodeEntities(alt).slice(0, 200) } : null;
};

/** Text of a tag soup, without the tags and without anything a browser would run. */
const bare = (html: string) => decodeEntities(html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|svg)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ').replace(/<[^>]*>?/g, ' ')).replace(/[<>]/g, ' ').replace(/\s+/g, ' ');

function inline(tokens: Token[] | undefined, base: string): Inline[] {
  const out: Inline[] = [];
  const text = (v: string) => { const last = out.at(-1); if (last?.t === 'text') last.v += v; else if (v) out.push({ t: 'text', v }); };
  for (const t of tokens ?? []) {
    if (t.type === 'strong' || t.type === 'em' || t.type === 'del') { const c = inline(t.tokens, base); if (t.type === 'del') out.push(...c); else if (c.length) out.push({ t: t.type === 'strong' ? 'b' : 'i', c }); }
    else if (t.type === 'codespan') out.push({ t: 'code', v: decodeEntities((t as Tokens.Codespan).text) });
    else if (t.type === 'link') { const c = inline(t.tokens, base); const href = web((t as Tokens.Link).href, base); if (href && c.length) out.push({ t: 'a', href, c }); else out.push(...c); }
    else if (t.type === 'br') text(' ');
    else if (t.type === 'html' || t.type === 'image') continue;
    else if ('tokens' in t && t.tokens) for (const x of inline(t.tokens, base)) { if (x.t === 'text') text(x.v); else out.push(x); }
    else text(decodeEntities(((t as Tokens.Text).text ?? '').replace(/\n/g, ' ')));
  }
  return out;
}
const says = (c: Inline[]): boolean => c.some((x) => ('v' in x ? x.v.trim() !== '' : says(x.c)));

/** Pictures anywhere inside a paragraph, in order; blocks hold them on their own line. */
function pictures(tokens: Token[] | undefined, base: string): Block[] {
  return (tokens ?? []).flatMap((t) => {
    if (t.type === 'image') { const p = picture((t as Tokens.Image).href, (t as Tokens.Image).text, base); return p ? [p] : []; }
    if (t.type === 'html') return htmlPictures((t as Tokens.HTML).text, base);
    return 'tokens' in t && t.tokens ? pictures(t.tokens, base) : [];
  });
}
const htmlPictures = (html: string, base: string): Block[] =>
  [...html.matchAll(/<img\b[^>]*>/gi)].flatMap(([tag]) => {
    const attr = (n: string) => new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
    const src = attr('src'), alt = attr('alt');
    const p = src && picture(src[1] ?? src[2], alt?.[1] ?? alt?.[2] ?? '', base);
    return p ? [p] : [];
  });

function blocks(tokens: Token[], base: string): Block[] {
  const out: Block[] = [];
  for (const t of tokens) {
    if (t.type === 'heading') { const c = inline(t.tokens, base); if (says(c)) out.push({ t: 'h', level: (t as Tokens.Heading).depth, c }); out.push(...pictures(t.tokens, base)); }
    else if (t.type === 'paragraph' || t.type === 'text') {
      const c = 'tokens' in t && t.tokens ? inline(t.tokens, base) : [{ t: 'text' as const, v: decodeEntities((t as Tokens.Text).text) }];
      if (says(c)) out.push({ t: 'p', c });
      if ('tokens' in t) out.push(...pictures(t.tokens, base));
    }
    else if (t.type === 'code') { const v = (t as Tokens.Code).text; if (v.trim()) out.push({ t: 'code', v }); }
    else if (t.type === 'blockquote') { const c = blocks(t.tokens ?? [], base); if (c.length) out.push({ t: 'quote', c }); }
    else if (t.type === 'list') { const items = (t as Tokens.List).items.map((i) => blocks(i.tokens, base)).filter((i) => i.length); const start = Number((t as Tokens.List).start) || 1; if (items.length) out.push({ t: 'list', ordered: (t as Tokens.List).ordered, ...(start > 1 ? { start } : {}), items }); }
    else if (t.type === 'table') out.push({ t: 'table', head: (t as Tokens.Table).header.map((h) => inline(h.tokens, base)), rows: (t as Tokens.Table).rows.map((r) => r.map((x) => inline(x.tokens, base))) });
    else if (t.type === 'html') { const v = bare((t as Tokens.HTML).text).trim(); if (v) out.push({ t: 'p', c: [{ t: 'text', v }] }); out.push(...htmlPictures((t as Tokens.HTML).text, base)); }
  }
  return out;
}

export function toBlocks(markdown: string, base: string): Block[] {
  const md = markdown
    .replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
    .replace(/\{%\s*(?:youtube|embed\s+https?:\/\/(?:youtu\.be|www\.youtube\.com\/embed))[\s/]+([\w-]{11})[^%]*%\}/gi, '[Video](https://www.youtube.com/watch?v=$1)')
    .replace(/\{%\s*github\s+(?:https?:\/\/github\.com\/)?([\w-]+\/[\w.-]+)[^%]*%\}/gi, '[$1 on GitHub](https://github.com/$1)')
    .replace(/\{%\s*\w+\s+(https?:\/\/[^\s%]+)[^%]*%\}/gi, '<$1>')
    .replace(/\{%\s*(?:details|collapsible)\s*([^%]*)%\}/gi, '\n**$1**\n').replace(/\{%[^%]*%\}/g, '');
  return blocks(marked.lexer(md, { gfm: true }), base);
}
