import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { awardOf, devRow, devTagline, devTitle, eventName, parseAnnounced, parseDevWinners, topicsOf } from '@/lib/vault/announced';
import { cleanVault } from '@/lib/vault/clean';

const list = readFileSync(path.join(__dirname, '../../data/announced-winners.txt'), 'utf8');

describe('the hand-kept list', () => {
  const rows = parseAnnounced(list);
  it('reads every project, each with its own id, an announcement and a description', () => {
    expect(rows).toHaveLength(189);
    expect(new Set(rows.map((r) => r.uid)).size).toBe(189);
    for (const r of rows) {
      expect(r.announcement, r.project).toMatch(/^https:/);
      for (const u of [r.github, r.video] as string[]) if (u) expect(u, r.project).toMatch(/^https:/);
      expect(String(r.tagline).length, r.project).toBeGreaterThan(20);
    }
  });
  it('survives the same cleaning as the vault', () => {
    const { rows: clean, dropped } = cleanVault(rows);
    expect(dropped).toBe(0);
    expect(clean.find((r) => r.title === 'CrossBeam')).toMatchObject({ company: 'Anthropic', year: 2026, place: 1, category: 'Overall top 3', github: 'https://github.com/mikeOnBreeze/cc-crossbeam' });
  });
  it('says which line is broken', () => {
    expect(() => parseAnnounced('@ A | B | 2025 | https://a.com\nX | Winner')).toThrow('line 2');
    expect(() => parseAnnounced('X | Winner | does things | | | |')).toThrow('line 1');
  });
});

it('reads places, and keeps a track place apart from an overall one', () => {
  expect(awardOf('First place, Recruit track')).toEqual({ place: '1st', track: 'Recruit', category: 'Track top 3' });
  expect(awardOf('Grand Prize, Second Place')).toMatchObject({ place: '2nd', category: 'Overall top 3' });
  expect(awardOf('Global top 3 winner')).toMatchObject({ place: '', category: 'Other winner' });
});

describe('DEV announcements', () => {
  it('reads the older style, and does not call runners-up winners', () => {
    const md = '**Search No More: @a**\n{% embed https://dev.to/a/one-1 %}\n**All Grand Prize Winners will receive**:\n- $1\n### And, our 10 Runners-Up, in random order!\n{% link https://dev.to/b/two-2 %}\n{% link https://dev.to/devteam/rules-1 %}';
    expect(parseDevWinners(md)).toEqual([{ path: 'a/one-1', award: 'Search No More category' }, { path: 'b/two-2', award: 'Runner-up' }]);
  });
  it('reads the newer style and stops before the closing sections', () => {
    const md = "## Congratulations To…\n### Best Use of Mux\n{% embed https://dev.to/a/one-1 %}\n### Sunbeam\n{% embed https://dev.to/c/three-3 %}\n### Honorable Mentions\n{% embed https://dev.to/d/four-4 %}\n## What's next?\n{% embed https://dev.to/x/ad-9 %}";
    expect(parseDevWinners(md)).toEqual([{ path: 'a/one-1', award: 'Best Use of Mux' }, { path: 'c/three-3', award: 'Winner' }, { path: 'd/four-4', award: 'Honorable mention' }]);
  });
  it.each([['Sunbeam: AI-powered visual assistant for the visually impaired', 'Sunbeam'], ['[GitHub Copilot CLI Challenge] 🚀 Shipit - deploy faster', 'Shipit'], ['MongoDB Atlas Hackathon 2022 on DEV: Feature Flag Manager in Rust', 'Feature Flag Manager in Rust'],
    ['P1: AppBrickie - Smart Github Action', 'AppBrickie'], ['Meet Auty, a bot designed to support and guide autistic individuals who like bots - on Coze', 'Auty'], ['Introducing ✨ Relano - Create beautiful videos', 'Relano'],
    ['Linode + DEV Hackathon ( The Cyber Painter)', 'The Cyber Painter'], ['Linode + DEV Hackathon', ''], ['Build, Test and Deploy your Android Application', 'Build, Test and Deploy your Android Application'], ['Desk Puppy, a pixel dog that wags', 'Desk Puppy']])('%s', (a, b) => expect(devTitle(a)).toBe(b));
});

it('taglines skip template comments, front matter and notes to the judges', () => {
  expect(devTagline('[Instructions]: # (To submit to the Hackathon on DEV, please fill out all sections.)\r\n\r\n### Overview\r\nA client app that lets people say their health numbers aloud.')).toBe('A client app that lets people say their health numbers aloud.');
  expect(devTagline('---\ntitle: Azure Trial Hackathon\ndescription: My submission to the hackathon\n---\n\nA small picture board that keeps your pins on Azure storage.')).toBe('A small picture board that keeps your pins on Azure storage.');
  expect(devTagline("Note: We'd also like to consider our project for the Best Tutorial track!\n\nDawn publishes news that nobody can quietly take down.")).toBe('Dawn publishes news that nobody can quietly take down.');
});

it('an announcement title becomes the event name', () => {
  expect(eventName('Announcing: The Twilio Hackathon Winners!')).toBe('Twilio Hackathon');
  expect(eventName('Congrats to the "Worldwide Show and Tell Challenge" Presented by Mux Winners!')).toBe('Worldwide Show and Tell Challenge');
  expect(eventName('Congrats to the Redis AI Challenge Winners!')).toBe('Redis AI Challenge');
});

it('a DEV award is shown in its own words, never as a numbered place', () => {
  const row = devRow({ title: 'Sunbeam: helper', url: 'https://dev.to/a/b', body_markdown: 'Sunbeam describes the room to people who cannot see it.' }, { company: 'Google', hackathon: 'X', year: 2025, announcement: 'https://dev.to/devteam/x' }, 'Overall Prompt Winner')!;
  expect(row).toMatchObject({ place: '', category: 'Other winner', prize_label: 'Overall Prompt Winner' });
  const long = "## Without further delay, let's meet our five grand prize winners and their awesome projects:\n{% post a/b %}";
  expect(parseDevWinners(long)).toEqual([{ path: 'a/b', award: 'Grand prize winner' }]);
});

it('a place or a university is not listed as team members', () => {
  const [r] = parseAnnounced('@ Samsung | S 2024 | 2024 | https://a.b/c\nMETAL | Winner | Removes arsenic from water. | ~Udupi, Karnataka | | |');
  expect(r).toMatchObject({ team: ['Team from Udupi, Karnataka'], team_size: null });
});

it('reads a listing’s topics from its text, and none from ordinary hackathon talk', () => {
  expect(topicsOf('Problem tracks: FinTech payments and fraud, HealthTech for patients in every hospital, climate and carbon tracking on the farm.')).toEqual(expect.arrayContaining(['Health & Accessibility', 'Climate, Sustainability & Agriculture']));
  expect(topicsOf('Students learn together in teams, meet the developer community, and submit a report. Food and water are provided at the venue. Payment of prize money follows; data privacy and security rules apply.')).toEqual([]);
});
