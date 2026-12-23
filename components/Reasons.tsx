import { Briefcase, Building2, CircleHelp, IndianRupee, PlaneTakeoff, type LucideIcon } from 'lucide-react';
import type { ValueKind, ValueReason } from '@/lib/value/types';

const ICON: Record<ValueKind, LucideIcon> = { cash: IndianRupee, career: Briefcase, bigtech: Building2, abroad: PlaneTakeoff };
const CAUTION: Record<string, string> = {
  prize_unverified: 'Prize not verified', eligibility_unknown: 'Check that India is eligible', not_eligible: 'India is not eligible', far: 'Far from your cities',
  repeat_organiser: 'Organiser posts many near-identical ones',
};

export function Reasons({ reasons, flags }: { reasons: ValueReason[]; flags: string[] }) {
  return (
    <ul className="space-y-0.5 text-[0.9375rem] leading-snug">
      {reasons.map(({ kind, label }) => {
        const Icon = ICON[kind] ?? CircleHelp;
        return (
          <li key={kind} className="flex gap-2">
            <Icon className="mt-0.5 size-4 shrink-0 text-sign" aria-hidden="true" />
            <span className={kind === 'cash' ? 'font-bold' : undefined}>{label}</span>
          </li>
        );
      })}
      {flags.filter((f) => CAUTION[f]).map((f) => (
        <li key={f} className="flex gap-2 text-board-muted">
          <CircleHelp className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {CAUTION[f]}
        </li>
      ))}
    </ul>
  );
}
