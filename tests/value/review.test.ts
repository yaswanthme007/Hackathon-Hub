import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));
import { askGroq, groundReview, RateLimited, reviewPending } from '@/lib/value/review';

const page = 'Grand prize: ₹2,00,000 cash. Winners get a paid internship at Acme. Open to students across India.';
const base = {
  total_cash: 200000, cash_currency: 'INR', cash_quote: '₹2,00,000 cash', career: true, career_note: 'Paid internship at Acme', career_quote: 'a paid internship at Acme',
  travel_abroad_paid: null, travel_quote: null, india_eligible: true, eligibility_quote: 'Open to students across India', summary: 'Build X.', why_apply: 'Cash and a job.',
};
const reply = (content: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }), { status })) as unknown as typeof fetch;

describe('groundReview', () => {
  it('keeps claims whose quote is on the page', () => {
    expect(groundReview(base, page, 'm')).toMatchObject({ prizeConfirmed: true, cashInr: 200000, career: true, careerNote: 'Paid internship at Acme', indiaEligible: true, travelAbroad: null });
  });
  it('drops claims with an invented quote', () => {
    const r = groundReview({ ...base, total_cash: 100_000_000, cash_quote: '₹10 crore prize pool', travel_abroad_paid: true, travel_quote: 'free trip to Japan', india_eligible: false, eligibility_quote: 'US only' }, page, 'm');
    expect(r).toMatchObject({ prizeConfirmed: null, cashInr: null, travelAbroad: null, indiaEligible: null });
  });
  it('converts dollars and ignores currencies it cannot convert', () => {
    expect(groundReview({ ...base, total_cash: 1000, cash_currency: 'usd', cash_quote: '$1,000' }, 'win $1,000', 'm').cashInr).toBe(83330);
    expect(groundReview({ ...base, total_cash: 1000, cash_currency: 'EUR', cash_quote: '€1,000' }, 'win €1,000', 'm').cashInr).toBeNull();
  });
});

describe('askGroq', () => {
  it('asks for strict JSON and returns the grounded answer', async () => {
    const f = reply(base);
    expect((await askGroq(page, 'T', 'key', 'm', f)).cashInr).toBe(200000);
    const body = JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.response_format.json_schema).toMatchObject({ strict: true, schema: { additionalProperties: false } });
    expect(body.response_format.json_schema.schema.required).toHaveLength(12);
  });
  it('rejects junk and flags a rate limit', async () => {
    await expect(askGroq(page, 'T', 'k', 'm', reply('not json'))).rejects.toThrow();
    await expect(askGroq(page, 'T', 'k', 'm', reply('{}', 429))).rejects.toBeInstanceOf(RateLimited);
  });
});

it('does nothing without a key', async () => {
  vi.stubEnv('GROQ_API_KEY', '');
  expect(await reviewPending()).toEqual({ reviewed: 0, failed: 0, skipped: 'no_key' });
  vi.unstubAllEnvs();
});
