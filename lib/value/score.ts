import type { AiReview, ValueFlag, ValueReason, ValueTier } from './types';
import { formatInr } from './money';

// Owner's rules (docs/superpowers/specs/2026-12-23-value-first-design.md).
export const CASH_MIN_INDIA = 100_000;
export const CASH_MIN_GLOBAL = 415_000; // about USD 5,000
export const CASH_FAR = 500_000;
export const CASH_NEEDS_PROOF = 2_500_000;
export const TOP_SCORE = 60;

export type Scorable = {
  source: string;
  kind: 'hackathon' | 'event';
  title: string;
  organizer: string | null;
  description: string | null;
  detail: string | null;
  prizeInr: number | null;
  career: boolean;
  mode: 'online' | 'offline' | 'hybrid' | null;
  location: string | null;
  city: string | null;
  country: string | null;
};

// Names safe to spot in a title; the second list is ordinary words, so only an organiser match counts.
const COMPANY = /\b(google|microsoft|amazon|aws|nvidia|ibm|adobe|salesforce|oracle|samsung|qualcomm|cisco|flipkart|walmart|goldman sachs|jp ?morgan|american express|mastercard|openai|anthropic|databricks|snowflake|mongodb|github|siemens|bosch|honeywell|infosys|tcs|accenture|deloitte|mercedes[- ]benz|isro|vercel|cloudflare|hugging ?face|twilio|jetbrains|cognizant|wipro|paypal|atlassian|servicenow)\b/i;
const COMPANY_ORGANISER = /^(meta|apple|intel|sap|uber|visa|jio|tata\b.*|x|xai|stripe|notion|modal|nebius|hpe|nasa)$/i;
// College chapters and training sellers borrow a company's name without being run by it.
const BORROWED = /\b(sbg|student builder|student club|on campus|gdsc|gdg on|community|training|academy|user group|learning|college|university|institute)\b/i;
const TRAVEL = /\b(travel grants?|all[- ]expenses?[- ]paid|fully[- ]funded (?:trip|travel|visit)|sponsored (?:trip|visit) (?:to|abroad)|visa sponsorship|(?:flights?|airfare)(?:\s*(?:,|and|&|\+)\s*(?:hotels?|stay|accommodation|visa))+[^.]{0,40}(?:covered|sponsored|provided|paid|included)|trip to (?:japan|singapore|dubai|the us|usa|san francisco|london|the uk|germany|europe|korea|taiwan|switzerland|canada|australia))\b/i;
const HIRING = /\b(hiring|recruit(?:ing|ment)|career fair|placement drive|job fair)\b/i;
const HOME_CITY = /\b(chennai|bengaluru|bangalore|hyderabad|secunderabad)\b/i;
const GLOBAL = new Set(['devpost', 'mlh', 'hackclub', 'watchlist']);

export function companyIn(title: string, organizer: string | null): string | null {
  const org = organizer?.trim() ?? '';
  if (org && !BORROWED.test(org)) {
    const m = org.match(COMPANY) ?? org.match(COMPANY_ORGANISER);
    if (m) return m[0];
  }
  if (BORROWED.test(org) || BORROWED.test(title)) return null;
  return title.replace(/\b[\w-]+(?:\.[\w-]+)+\b/g, ' ').match(COMPANY)?.[0] ?? null; // "x.vercel.app" is an address, not a sponsor
}

/** Indian sites leave the country out; on a worldwide site a missing country says nothing. */
const inIndia = (l: Pick<Scorable, 'country' | 'location' | 'source'>) =>
  l.country?.trim() ? /^(in|ind|india)$/i.test(l.country.trim()) : !GLOBAL.has(l.source) || /\bindia\b/i.test(l.location ?? '');

export function scoreListing(
  l: Scorable,
  ai: AiReview | null,
): { score: number; tier: ValueTier; reasons: ValueReason[]; flags: ValueFlag[] } {
  const reasons: ValueReason[] = [];
  const flags: ValueFlag[] = [];
  let score = 10;

  const company = companyIn(l.title, l.organizer);
  const cash = ai?.prizeConfirmed === true && ai.cashInr ? ai.cashInr : (l.prizeInr ?? 0);
  const cashMin = GLOBAL.has(l.source) ? CASH_MIN_GLOBAL : CASH_MIN_INDIA;
  const unproven =
    ai?.prizeConfirmed === false || (cash > CASH_NEEDS_PROOF && !company && !GLOBAL.has(l.source) && ai?.prizeConfirmed !== true);

  if (l.kind === 'hackathon' && cash >= cashMin) {
    reasons.push({ kind: 'cash', label: `${formatInr(cash)} in prizes` });
    if (unproven) {
      flags.push('prize_unverified');
      score += 15;
    } else score += Math.min(60, 30 + 20 * Math.log10(cash / CASH_MIN_INDIA));
  }
  const career = ai?.career ?? (l.career || HIRING.test(l.title));
  if (career) {
    reasons.push({ kind: 'career', label: ai?.careerNote || 'Job or internship on offer' });
    score += 25;
  }
  if (company) {
    reasons.push({ kind: 'bigtech', label: `Run by or with ${company[0].toUpperCase()}${company.slice(1)}` });
    score += 20;
  } else if (l.source === 'watchlist') {
    reasons.push({ kind: 'bigtech', label: 'On your watchlist' });
    score += 20;
  }
  const abroad = ai?.travelAbroad ?? TRAVEL.test(`${l.description ?? ''} ${l.detail ?? ''}`);
  if (abroad) {
    reasons.push({ kind: 'abroad', label: 'Travel abroad paid for' });
    score += 25;
  }

  const has = (k: ValueReason['kind']) => reasons.some((r) => r.kind === k);
  const nearby = l.mode === 'online' || l.mode === null || (HOME_CITY.test(`${l.city ?? ''} ${l.location ?? ''}`) && (!l.country || inIndia(l)));
  let show = reasons.length > 0;
  if (!nearby) {
    const worthIt = inIndia(l)
      ? l.kind === 'hackathon' && ((cash >= CASH_FAR && !unproven) || career || abroad)
      : abroad;
    if (!worthIt) {
      flags.push('far');
      show = false;
    }
  }
  if (l.kind === 'event' && !has('bigtech') && !has('career')) show = false;
  if (ai?.indiaEligible === false) {
    flags.push('not_eligible');
    show = false;
  } else if (GLOBAL.has(l.source) && l.source !== 'watchlist' && ai?.indiaEligible !== true) flags.push('eligibility_unknown');

  score = Math.min(99, Math.round(score));
  const tier: ValueTier = !show ? 'hidden' : score >= TOP_SCORE && !flags.includes('prize_unverified') ? 'top' : 'good';
  return { score, tier, reasons, flags };
}
