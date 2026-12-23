export const STAGE_LABEL = { saved: 'Saved', applied: 'Applied', shortlisted: 'Shortlisted', accepted: 'Won or accepted', rejected: 'Not selected' } as const;
export type StageName = keyof typeof STAGE_LABEL;
/** What needs action first. */
export const STAGE_ORDER: StageName[] = ['shortlisted', 'saved', 'applied', 'accepted', 'rejected'];
