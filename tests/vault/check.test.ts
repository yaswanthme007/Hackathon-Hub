import { describe, expect, it } from 'vitest';
import { checkRow, devpostOrigin, githubRepo, names, youtubeId, type CheckInput, type SeedRow } from '@/lib/vault/check';

const O = 'https://run.devpost.com';
const row: SeedRow = { uid: 'dp-7-rehearsal', project: 'Rehearsal', hackathon_url: `${O}/`, url: 'https://devpost.com/software/rehearsal', video: 'https://www.youtube.com/watch?v=BIZWTvgh4OU', github: 'https://github.com/a/b/tree/main' };
const input = (o: Partial<CheckInput> = {}): CheckInput => ({ hackathons: new Map([[O, { origin: O, id: 7, title: 'Cloud Run Hackathon', winnersAnnounced: true }]]), videos: new Map(), repos: new Map(), pages: new Map(), ...o });

describe('checkRow', () => {
  it('passes a project whose hackathon is real and whose video is live', () => {
    const c = checkRow(row, input({ videos: new Map([['BIZWTvgh4OU', { url: '', status: 200, title: 'Rehearsal: demo' }]]) }));
    expect(c).toEqual({ verified: 'project', hackathon: 'confirmed', video: 'live', repo: 'unread', nameInVideo: true });
  });
  it('passes on the code alone', () => expect(checkRow(row, input({ repos: new Map([['a/b', { url: '', status: 200 }]]) })).verified).toBe('project'));
  it('does not call a project checked when its hackathon was not found or has another id', () => {
    const live = { videos: new Map([['BIZWTvgh4OU', { url: '', status: 200, title: '' }]]) };
    expect(checkRow(row, input({ ...live, hackathons: new Map() }))).toMatchObject({ verified: 'unconfirmed', hackathon: 'not_found' });
    expect(checkRow({ ...row, uid: 'dp-8-rehearsal' }, input(live))).toMatchObject({ verified: 'unconfirmed', hackathon: 'id_differs' });
  });
  it('separates dead links from ones that could not be read', () => {
    const c = checkRow(row, input({ videos: new Map([['BIZWTvgh4OU', { url: '', status: 404 }]]), repos: new Map([['a/b', { url: '', status: 0 }]]) }));
    expect(c).toMatchObject({ verified: 'unconfirmed', video: 'gone', repo: 'unread' });
  });
  it('confirms a win only when the announcement names the project', () => {
    const r: SeedRow = { uid: 'ot-1', project: 'Kind Threads', url: 'https://ibm.com/a', hackathon_url: '' };
    const page = (text: string, status = 200) => input({ pages: new Map([['https://ibm.com/a', { url: '', status, text }]]) });
    expect(checkRow(r, page('First: Kind-Threads!')).verified).toBe('announcement');
    expect(checkRow(r, page('Someone else won')).verified).toBe('unconfirmed');
    expect(checkRow(r, page('Kind Threads', 403)).verified).toBe('unconfirmed');
  });
});

it('reads video and repository addresses', () => {
  for (const u of ['https://youtu.be/BIZWTvgh4OU?t=3', 'https://www.youtube.com/embed/BIZWTvgh4OU', 'https://youtube.com/watch?app=x&v=BIZWTvgh4OU', 'https://youtube.com/shorts/BIZWTvgh4OU']) expect(youtubeId(u)).toBe('BIZWTvgh4OU');
  for (const u of ['https://www.youtube.com/watch?v=playlist', 'https://vimeo.com/1', '', null]) expect(youtubeId(u)).toBeNull();
  expect(githubRepo('https://github.com/a/b.git')).toBe('a/b');
  for (const u of ['https://github.com/a', 'https://github.com/orgs/x', 'https://gitlab.com/a/b', 'https://github.com/a/..']) expect(githubRepo(u)).toBeNull();
  expect(devpostOrigin('https://Run.devpost.com/x')).toBe(O);
  expect(devpostOrigin('https://run.devpost.com.evil.com')).toBeNull();
});
it('matches names as whole words, or by the part before a subtitle', () => {
  expect(names('The echoes of time', 'Echo')).toBe(false);
  expect(names('CuidAgent demo', 'CuidAgent — agentic care companion for treatment at home')).toBe(true);
  expect(names('anything', '.')).toBe(false);
});
