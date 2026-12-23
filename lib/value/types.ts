export type ValueKind = 'cash' | 'career' | 'bigtech' | 'abroad';
export type ValueReason = { kind: ValueKind; label: string };
export type ValueTier = 'top' | 'good' | 'hidden';
export type ValueFlag = 'prize_unverified' | 'far' | 'not_eligible' | 'eligibility_unknown' | 'repeat_organiser';

/** What the AI read on the page. `null` means the page does not say. */
export type AiReview = {
  prizeConfirmed: boolean | null;
  cashInr: number | null;
  career: boolean | null;
  careerNote: string | null;
  travelAbroad: boolean | null;
  indiaEligible: boolean | null;
  summary: string;
  whyApply: string;
  model: string;
  at: string;
};
