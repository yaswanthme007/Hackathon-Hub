import { describe, it, expect } from 'vitest';
import { companyIn, scoreListing, type Scorable } from '@/lib/value/score';
import type { AiReview } from '@/lib/value/types';
import { formatInr, maxAmountInr } from '@/lib/value/money';
import { findDuplicates, repeatOrganisers } from '@/lib/value/refresh';

const L = (o: Partial<Scorable> = {}): Scorable => ({
  source: 'unstop', kind: 'hackathon', title: 'Some Hack', organizer: 'Some College', description: null, detail: null,
  prizeInr: null, career: false, mode: 'online', location: null, city: null, country: null, ...o,
});
const AI = (o: Partial<AiReview> = {}): AiReview => ({
  prizeConfirmed: null, cashInr: null, career: null, careerNote: null, travelAbroad: null, indiaEligible: null,
  summary: '', whyApply: '', model: 'm', at: '', ...o,
});
const kinds = (o: Partial<Scorable>, ai: AiReview | null = null) => scoreListing(L(o), ai).reasons.map((r) => r.kind);

describe('scoreListing: cash', () => {
  it('INR 1 lakh passes on Unstop, just below does not', () => {
    expect(scoreListing(L({ prizeInr: 100_000 }), null).tier).toBe('good');
    expect(scoreListing(L({ prizeInr: 99_999 }), null).tier).toBe('hidden');
  });
  it('global sites need about USD 5,000', () => {
    expect(scoreListing(L({ source: 'devpost', prizeInr: maxAmountInr('$5,000') }), null).tier).toBe('good');
    expect(scoreListing(L({ source: 'devpost', prizeInr: maxAmountInr('$4,500') }), null).tier).toBe('hidden');
  });
  it('a huge prize from an unknown organiser is unverified and never top', () => {
    const v = scoreListing(L({ prizeInr: 100_315_000, career: true, title: 'Hack State 2026' }), null);
    expect(v.flags).toContain('prize_unverified');
    expect(v.tier).toBe('good');
  });
  it('AI confirmation clears the flag, and a denied prize sets it', () => {
    expect(scoreListing(L({ prizeInr: 3_500_000 }), AI({ prizeConfirmed: true })).tier).toBe('top');
    expect(scoreListing(L({ prizeInr: 200_000 }), AI({ prizeConfirmed: false })).flags).toContain('prize_unverified');
  });
  it('big tech with a large prize ranks top', () => {
    const v = scoreListing(L({ source: 'devpost', organizer: 'Amazon', title: 'AWS Agents', prizeInr: maxAmountInr('$40,000') }), null);
    expect(v.tier).toBe('top');
    expect(v.flags).toEqual(['eligibility_unknown']);
  });
});

describe('scoreListing: place', () => {
  const at = (city: string, o: Partial<Scorable> = {}) => scoreListing(L({ mode: 'offline', city, country: 'India', ...o }), null);
  it.each(['Chennai', 'Bengaluru', 'Bangalore', 'Hyderabad'])('%s counts as nearby', (c) => expect(at(c, { prizeInr: 150_000 }).tier).toBe('good'));
  it('another city needs INR 5 lakh or a career prize', () => {
    expect(at('Delhi', { prizeInr: 499_000 })).toMatchObject({ tier: 'hidden', flags: ['far'] });
    expect(at('Delhi', { prizeInr: 500_000 }).tier).not.toBe('hidden');
    expect(at('Delhi', { prizeInr: 3_550_000 }).tier).toBe('hidden'); // unproven figure is no reason to travel
    expect(at('Kanpur', { career: true }).tier).toBe('good');
  });
  it('in person outside India shows only with travel paid', () => {
    const o = { source: 'mlh', mode: 'offline' as const, city: 'Montreal', country: 'CA', prizeInr: 5_000_000 };
    expect(scoreListing(L(o), null).tier).toBe('hidden');
    expect(scoreListing(L({ ...o, detail: 'We offer travel grants to all hackers.' }), null).tier).not.toBe('hidden');
  });
});

describe('scoreListing: career, big tech, abroad', () => {
  it('a drone flight is not travel abroad', () => {
    expect(kinds({ detail: 'Pilots must complete the flight course; flight time 10 minutes.' })).toEqual([]);
  });
  it.each(['Flights and hotels covered for finalists', 'Winners get a trip to Japan', 'All-expenses-paid finals'])('%s is', (d) =>
    expect(kinds({ detail: d })).toContain('abroad'));
  it('borrowed company names do not count', () => {
    expect(companyIn('AWS & AI: Your First Step', 'AWS SBG at Modern Institute')).toBeNull();
    expect(companyIn('Intro to AWS', 'Cloud Training Meetup')).toBeNull();
    expect(companyIn('Meta-learning jam', 'Someone')).toBeNull();
    expect(companyIn('Build Night', 'NVIDIA')).toBe('NVIDIA');
    expect(companyIn('Anything', 'Meta')).toBe('Meta');
  });
  it('events need big tech or hiring', () => {
    const e = { source: 'luma', kind: 'event' as const, mode: 'offline' as const, city: 'Bengaluru', country: 'IN' };
    expect(scoreListing(L({ ...e, organizer: 'Growth Signal', title: 'Marketing Mixer' }), null).tier).toBe('hidden');
    expect(scoreListing(L({ ...e, organizer: 'NVIDIA', title: 'Build-A-Claw: Bangalore' }), null).tier).toBe('good');
  });
  it('AI saying India cannot enter hides it', () => {
    expect(scoreListing(L({ source: 'devpost', prizeInr: 5_000_000 }), AI({ indiaEligible: false }))).toMatchObject({ tier: 'hidden', flags: ['not_eligible'] });
  });
  it('AI saying there is no job removes the career reason', () => {
    expect(kinds({ career: true }, AI({ career: false }))).toEqual([]);
  });
});

describe('money', () => {
  it.each([['₹5 lakh', 500_000], ['Rs. 1,50,000', 150_000], ['INR 2 crore', 20_000_000], ['$10k', 833_300], ['no money', null], ['5 lakh users', null]])('%s', (t, n) =>
    expect(maxAmountInr(t as string)).toBe(n));
  it('near keeps only amounts beside the word', () => {
    expect(maxAmountInr(`Prize pool ₹2 lakh. ${'x '.repeat(80)} Fee Rs 9,00,000`, /prize/i)).toBe(200_000);
  });
  it('formats in lakh and crore', () => {
    expect([45_000, 150_000, 2_000_000, 100_315_000].map(formatInr)).toEqual(['₹45,000', '₹1.5 lakh', '₹20 lakh', '₹10 crore']);
  });
});

describe('findDuplicates', () => {
  const r = (id: string, source: string, o = {}) => ({ id, source, title: 'Hack The Future 3.0', valueScore: 50, tracked: false, endsAt: null, registrationDeadline: null, ...o });
  it('keeps the tracked copy, else the higher score', () => {
    expect([...findDuplicates([r('a', 'devpost', { valueScore: 90 }), r('b', 'unstop', { tracked: true })])]).toEqual([['a', 'b']]);
    expect([...findDuplicates([r('a', 'devpost'), r('b', 'unstop', { valueScore: 90 })])]).toEqual([['a', 'b']]);
  });
  it('same site, or dates far apart, are different events', () => {
    expect(findDuplicates([r('a', 'unstop'), r('b', 'unstop')]).size).toBe(0);
    expect(findDuplicates([r('a', 'unstop', { endsAt: new Date('2027-01-01') }), r('b', 'devpost', { endsAt: new Date('2027-06-01') })]).size).toBe(0);
  });
});

describe('mistakes seen on live data (2026-12-23)', () => {
  const l = { source: 'devpost', kind: 'hackathon' as const, title: 'X', organizer: null, description: null, detail: null, prizeInr: 600_000, career: false, mode: 'offline' as const, location: 'Vietnam', city: null, country: null };
  it('a web address in the title is not a sponsor', () => {
    expect(companyIn('305 CodeFest 305Hackathons.vercel.app', null)).toBeNull();
    expect(companyIn('Build with Vercel', null)).toBe('Vercel');
  });
  it('a worldwide listing with no country is not assumed to be in India', () => {
    expect(scoreListing(l, null)).toMatchObject({ tier: 'hidden', flags: expect.arrayContaining(['far']) });
    expect(scoreListing({ ...l, location: 'Pune, India' }, null).tier).not.toBe('hidden');
    expect(scoreListing({ ...l, source: 'unstop', location: 'Pune' }, null).tier).not.toBe('hidden');
    expect(scoreListing({ ...l, location: 'Bengaluru' }, null).tier).not.toBe('hidden');
  });
  it('hand-checked watchlist entries carry no eligibility warning', () => {
    expect(scoreListing({ ...l, source: 'watchlist', mode: 'online' }, null).flags).toEqual([]);
  });
  it('spots organisers who post the same internship promise again and again', () => {
    const c = (organizer: string, kinds = ['career'], tier = 'good') => ({ organizer, reasons: kinds.map((kind) => ({ kind })), tier });
    expect([...repeatOrganisers([c('Mill'), c('mill '), c('Mill'), c('IIT'), c('IIT'), c('Big', ['career', 'cash']), c('Big', ['career', 'cash']), c('Big', ['career', 'cash'])])]).toEqual(['mill']);
  });
});
