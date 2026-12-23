import { describe, expect, it, vi } from 'vitest';
import { fetchStory, storySource, toBlocks } from '@/lib/vault/story';

describe('storySource', () => {
  it('prefers the DEV post, then the repository', () => {
    expect(storySource({ sourceUrl: 'https://dev.to/ann/my-app-1ab', github: 'https://github.com/a/b' })).toEqual({ label: 'the team’s DEV post', page: 'https://dev.to/ann/my-app-1ab', urls: ['https://dev.to/api/articles/ann/my-app-1ab'] });
    const g = storySource({ sourceUrl: 'https://devpost.com/software/x', github: 'https://github.com/a/b/tree/main/web' })!;
    expect(g.page).toBe('https://github.com/a/b');
    expect(g.urls[0]).toBe('https://raw.githubusercontent.com/a/b/HEAD/README.md');
  });
  it('has nothing for a Devpost page alone', () => {
    expect(storySource({ sourceUrl: 'https://devpost.com/software/x', github: null })).toBeNull();
    expect(storySource({ sourceUrl: 'https://dev.to/ann', github: 'https://github.com/a' })).toBeNull();
  });
});

describe('toBlocks', () => {
  const base = 'https://raw.githubusercontent.com/a/b/HEAD/README.md';
  it('turns markdown into plain blocks', () => {
    const b = toBlocks('# App\n\nHello **big** [site](https://x.dev/a) `code` &amp; more\n\n- one\n- two\n\n```js\nlet a = 1\n```', base);
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'list', 'code']);
    expect(b[1]).toEqual({ t: 'p', c: [{ t: 'text', v: 'Hello ' }, { t: 'b', c: [{ t: 'text', v: 'big' }] }, { t: 'text', v: ' ' }, { t: 'a', href: 'https://x.dev/a', c: [{ t: 'text', v: 'site' }] }, { t: 'text', v: ' ' }, { t: 'code', v: 'code' }, { t: 'text', v: ' & more' }] });
    expect(b[3]).toEqual({ t: 'code', v: 'let a = 1' });
  });
  it('keeps the numbers of a list that code blocks cut in two', () => {
    const b = toBlocks('1. One\n\n```\nx\n```\n\n2. Two', base);
    expect(b[0]).not.toHaveProperty('start');
    expect(b[2]).toMatchObject({ t: 'list', ordered: true, start: 2 });
  });
  it('never lets markup or script addresses through', () => {
    const out = JSON.stringify(toBlocks('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) <b onclick="x">bold</b> ![i](data:image/png;base64,AA)\n\n<div align="center"><h1>Title</h1><style>p{}</style></div>', base));
    expect(out).not.toMatch(/script|onerror|onclick|javascript|data:|<|style|p\{\}/);
    expect(out).toContain('bold');
    expect(out).toContain('Title');
  });
  it('resolves relative pictures, drops badges', () => {
    const b = toBlocks('![Shot](docs/a.png)\n\n![b](https://img.shields.io/x)\n\n<p align="center"><img src="./b.jpg" alt="B"></p>', base);
    expect(b).toEqual([{ t: 'img', src: 'https://raw.githubusercontent.com/a/b/HEAD/docs/a.png', alt: 'Shot' }, { t: 'img', src: 'https://raw.githubusercontent.com/a/b/HEAD/b.jpg', alt: 'B' }]);
  });
  it('turns DEV tags into links and keeps tables', () => {
    const b = toBlocks('{% embed https://a.dev/x %}\n\n{% youtube dQw4w9WgXcQ %}\n\n{% details More %}\nInside\n{% enddetails %}\n\n| A | B |\n|---|---|\n| 1 | 2 |', 'https://dev.to/a/b');
    const s = JSON.stringify(b);
    expect(s).toContain('"href":"https://a.dev/x"');
    expect(s).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(s).toContain('Inside');
    expect(s).not.toContain('{%');
    expect(b.at(-1)).toMatchObject({ t: 'table', head: [[{ v: 'A' }], [{ v: 'B' }]] });
  });
});

describe('fetchStory', () => {
  const src = (urls: string[]) => ({ label: 'x', page: 'https://github.com/a/b', urls });
  const reply = (map: Record<string, [number, string]>) => vi.fn(async (u: string) => ({ status: (map[u] ?? [404, ''])[0], text: (map[u] ?? [404, ''])[1] }));
  const long = 'A real write-up about the project. '.repeat(10);
  it('tries the next file name when one is missing', async () => {
    expect(await fetchStory(src(['u1', 'u2']), reply({ u2: [200, long] }))).toBe(long.trim());
  });
  it('null when there is nothing worth reading, so it is not asked again soon', async () => {
    expect(await fetchStory(src(['u1']), reply({}))).toBeNull();
    expect(await fetchStory(src(['u1']), reply({ u1: [200, '# title'] }))).toBeNull();
    expect(await fetchStory(src(['u1']), reply({ u1: [200, `# React + Vite\n\nThis template provides a minimal setup to get React working. ${long}`] }))).toBeNull();
  });
  it('undefined when the site did not answer properly, so it is tried again', async () => {
    expect(await fetchStory(src(['u1']), reply({ u1: [503, ''] }))).toBeUndefined();
    expect(await fetchStory(src(['u1']), vi.fn(async () => { throw new Error('timeout'); }))).toBeUndefined();
  });
  it('reads the body out of a DEV answer', async () => {
    const u = 'https://dev.to/api/articles/a/b';
    expect(await fetchStory(src([u]), reply({ [u]: [200, JSON.stringify({ body_markdown: long })] }))).toBe(long.trim());
  });
});
