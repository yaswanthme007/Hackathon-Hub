import type { Relation } from './events';
import type { Verified } from './types';

const ORDINAL = ['', '1st', '2nd', '3rd'];
type Won = { award: string | null; prizeLabel: string | null; place: number | null; hackathonName: string | null; year: number | null };

/** "Best Use of Data at NASA Space Apps Challenge 2025" */
export function wonLine(p: Won): string {
  const what = (p.prizeLabel ?? p.award)?.split(';')[0].trim() || (p.place ? `${ORDINAL[p.place] ?? `${p.place}th`} place` : 'Winner');
  const where = p.hackathonName ? ` at ${p.hackathonName}` : '';
  return `${what}${where}${p.year && !p.hackathonName?.includes(String(p.year)) ? `, ${p.year}` : ''}`;
}

export const groupTitle = (from: Relation | null, company: string | null): string =>
  from === 'same' ? 'Won at this hackathon' : from === 'edition' ? 'Won at earlier editions'
    : from === 'organiser' ? (company ? `Won at other ${company} hackathons` : 'Won at other hackathons by this organiser') : 'Won at other hackathons';

export function readLabel(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return host === 'devpost.com' ? 'Devpost page' : host === 'dev.to' ? 'DEV post' : host === 'kaggle.com' ? 'Kaggle page' : 'Project page';
}

/** How far the win was checked, in plain words. */
export const PROOF: Record<Verified, string> = {
  announcement: 'Win confirmed: the organiser’s announcement names this project.',
  project: 'The hackathon is real and the project’s video or code is live. The win is as recorded in the vault; we have not seen it on an announcement.',
  unconfirmed: 'Not confirmed. We found neither an announcement nor a working video or code link.',
};
