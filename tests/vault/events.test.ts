import { describe, expect, it } from 'vitest';
import { relation, seriesKey } from '@/lib/vault/events';

const ev = (hackathonName: string, company: string | null, hackathonUrl: string | null = null) => ({ hackathonName, company, hackathonUrl });
const listing = (title: string, organizer: string | null = null, url = 'https://unstop.com/x') => ({ title, organizer, url });

describe('seriesKey', () => {
  it('ignores the year, the edition number and filler words', () => {
    expect(seriesKey('Codegeist 2021')).toBe(seriesKey('Codegeist 2025'));
    expect(seriesKey('Flipkart GRiD 7.0')).toBe(seriesKey('Flipkart GRiD 8.0'));
    expect(seriesKey('Hack to the Future 4')).toBe(seriesKey('Hack to the Future 2020'));
    expect(seriesKey('Azure AI Hackathon')).not.toBe(seriesKey('GitLab AI Hackathon'));
  });
});

describe('relation', () => {
  it('same Devpost site is this very hackathon', () => {
    expect(relation(listing('Anything', null, 'https://kiro.devpost.com/?ref=x'), ev('Code with Kiro Hackathon', 'Amazon', 'https://kiro.devpost.com/'))).toBe('same');
    expect(relation(listing('Anything', null, 'https://devpost.com/a'), ev('Other', 'Zed', 'https://devpost.com/b'))).toBeNull();
  });
  it('same series, another year', () => {
    expect(relation(listing('Codegeist 2026'), ev('Codegeist 2022', 'Atlassian'))).toBe('edition');
    expect(relation(listing('NASA Space Apps Challenge 2026'), ev('NASA Space Apps Challenge', 'NASA'))).toBe('edition');
  });
  it('a series name made only of common words does not link two events', () => {
    expect(relation(listing('AI Hackathon 2026', 'Some College'), ev('AI Hackathon 2024', 'Intel'))).toBeNull();
    expect(relation(listing('Hackathon 2026'), ev('Hackathon', 'Intel'))).toBeNull();
  });
  it('same organiser, by its name or a product it is known for', () => {
    expect(relation(listing('Global Challenge', 'Amazon Web Services'), ev('Alexa Skills Challenge', 'Amazon'))).toBe('organiser');
    expect(relation(listing('AWS Breaking Barriers'), ev('Alexa Skills Challenge', 'Amazon'))).toBe('organiser');
    expect(relation(listing('Azure AI Developer Hackathon'), ev('Imagine Cup', 'Microsoft'))).toBe('organiser');
  });
  it('does not mistake ordinary words or student clubs for the company', () => {
    expect(relation(listing('Hack for Progress', 'City Council'), ev('KendoReact Challenge', 'Progress'))).toBeNull();
    expect(relation(listing('Metaverse Jam'), ev('Horizon', 'Meta'))).toBeNull();
    expect(relation(listing('Campus Hack', 'Google Developer Student Club, ABC College'), ev('Flutter Puzzle Hack', 'Google'))).toBeNull();
  });
});
