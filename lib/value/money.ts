export const INR_PER_USD = 83.33;
const MAX_INT = 2_000_000_000;

const UNIT: Record<string, number> = {
  k: 1e3, thousand: 1e3, l: 1e5, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, m: 1e6, million: 1e6, cr: 1e7, crore: 1e7, crores: 1e7,
};
const AMOUNT =
  /(₹|\brs\.?|\binr\b|\$|\busd\b)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|l|million|m|crores?|cr)?\b/gi;

/** Largest amount written in `text`, in rupees. With `near`, only amounts within 60 characters of a match count. */
export function maxAmountInr(text: string | null | undefined, near?: RegExp): number | null {
  if (!text) return null;
  let best: number | null = null;
  for (const m of text.matchAll(AMOUNT)) {
    if (near) {
      const from = Math.max(0, m.index - 60);
      if (!near.test(text.slice(from, m.index + m[0].length + 60))) continue;
    }
    const n = parseFloat(m[2].replace(/,/g, '')) * (m[3] ? UNIT[m[3].toLowerCase()] : 1);
    const inr = /\$|usd/i.test(m[1]) ? n * INR_PER_USD : n;
    if (Number.isFinite(inr) && inr > 0 && (best === null || inr > best)) best = inr;
  }
  return best === null ? null : Math.min(MAX_INT, Math.round(best));
}

/** ₹1.5 lakh, ₹20 lakh, ₹1 crore, ₹45,000 */
export function formatInr(n: number): string {
  const short = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-IN') : String(Math.round(v * 10) / 10));
  if (n >= 1e7) return `₹${short(n / 1e7)} crore`;
  if (n >= 1e5) return `₹${short(n / 1e5)} lakh`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
