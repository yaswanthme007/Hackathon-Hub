import Link from 'next/link';
import { FlapTime } from '@/components/ui/TimeLeft';
import type { ListingView } from '@/lib/listings/columns';
import { placeOf, SOURCE_LABEL, whenOf } from '@/lib/listings/show';
import { formatInTz } from '@/lib/time/format';
import { Reasons } from './Reasons';
import type { StageName } from '@/lib/pipeline/stages';
import { StageControl } from './StageControl';

const COLS = 'lg:grid lg:grid-cols-[10.5rem_minmax(0,1fr)_16rem_8rem_9rem] lg:items-center lg:gap-x-5';

function When({ l, now, tz, row }: { l: ListingView; now: Date; tz?: string; row: number }) {
  const w = whenOf(l, now);
  if (w.kind === 'open') return <span className="text-[0.9375rem] text-board-muted">No closing date given</span>;
  if (w.kind === 'expected')
    return <span className="text-[0.9375rem] leading-snug"><b>Not open yet</b><br /><span className="text-board-muted">Usually {formatInTz(w.at, tz, { month: 'long', year: 'numeric' })}</span></span>;
  return (
    <div>
      {w.kind !== 'closes' && <p className="mb-1 text-sm text-board-muted">{w.kind === 'opens' ? 'Opens in' : 'Starts in'}</p>}
      <FlapTime due={w.at} now={now} tz={tz} row={row} size="lg" />
    </div>
  );
}

export function Board({ items, stages, now, tz, signedIn, caption }: { items: ListingView[]; stages: Map<string, StageName>; now: Date; tz?: string; signedIn: boolean; caption: string }) {
  return (
    <section aria-label={caption} className="on-board overflow-hidden rounded-lg bg-board text-board-ink">
      <div aria-hidden="true" className={`hidden border-b-2 border-board-line px-5 pb-2 pt-3 text-sm font-semibold text-board-muted ${COLS}`}>
        <span>Closes in</span><span>What</span><span>Why it is worth it</span><span>Where</span><span />
      </div>
      <ol>
        {items.map((l, i) => (
          <li key={l.id} className={`relative grid grid-cols-1 gap-3 border-b border-board-line px-4 py-4 transition-colors last:border-0 hover:bg-board-raise sm:px-5 ${COLS}`}>
            <When l={l} now={now} tz={tz} row={i} />
            <div className="min-w-0">
              <h2 className="text-lg font-bold leading-snug">
                <Link href={`/h/${l.id}`} className="after:absolute after:inset-0">{l.title}</Link>
              </h2>
              <p className="text-[0.9375rem] text-board-muted">{l.organizer && l.organizer !== l.title ? `${l.organizer}, on ${SOURCE_LABEL[l.source]}` : `On ${SOURCE_LABEL[l.source]}`}</p>
            </div>
            {l.valueReasons.length || l.valueFlags.length ? <Reasons reasons={l.valueReasons} flags={l.valueFlags} /> : <p className="text-[0.9375rem] text-board-muted">Nothing that meets your rules</p>}
            <p className="hidden text-[0.9375rem] lg:block">{placeOf(l)}</p>
            <div className="relative z-10 flex items-center justify-between gap-4 lg:justify-self-end">
              <p className="text-[0.9375rem] lg:hidden">{placeOf(l)}</p>
              <StageControl id={l.id} stage={stages.get(l.id) ?? null} title={l.title} onBoard signedIn={signedIn} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
