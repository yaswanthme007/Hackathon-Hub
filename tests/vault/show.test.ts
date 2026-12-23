import { expect, it } from 'vitest';
import { groupTitle, readLabel, wonLine } from '@/lib/vault/show';

const p = (o: object) => ({ award: null, prizeLabel: null, place: null, hackathonName: 'Codegeist 2025', year: 2025, ...o });
it('says what was won, where and when, without repeating the year', () => {
  expect(wonLine(p({ award: '2nd Place; Bonus: Best Rovo Apps', prizeLabel: '2nd Place', place: 2 }))).toBe('2nd Place at Codegeist 2025');
  expect(wonLine(p({ award: 'Best Use of Data', hackathonName: 'Kiroween' }))).toBe('Best Use of Data at Kiroween, 2025');
  expect(wonLine(p({ place: 3, hackathonName: null }))).toBe('3rd place, 2025');
  expect(wonLine(p({ year: null, hackathonName: null }))).toBe('Winner');
});
it('names each group on a hackathon page', () => {
  expect(groupTitle('same', 'Meta')).toBe('Won at this hackathon');
  expect(groupTitle('edition', 'Meta')).toBe('Won at earlier editions');
  expect(groupTitle('organiser', 'Meta')).toBe('Won at other Meta hackathons');
  expect(groupTitle('organiser', null)).toBe('Won at other hackathons by this organiser');
  expect(groupTitle(null, 'Meta')).toBe('Won at other hackathons');
});
it('names where a project link goes', () => {
  expect(readLabel('https://devpost.com/software/x')).toBe('Devpost page');
  expect(readLabel('https://dev.to/a/b')).toBe('DEV post');
  expect(readLabel('https://www.kaggle.com/x')).toBe('Kaggle page');
  expect(readLabel('https://a.b/c')).toBe('Project page');
});
