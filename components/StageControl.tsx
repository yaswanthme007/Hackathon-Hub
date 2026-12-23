'use client';
import { Bookmark } from 'lucide-react';
import { api } from '@/lib/client';
import { STAGE_LABEL, type StageName } from '@/lib/pipeline/stages';
import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { useAction } from './useAction';


/** Save, then move along the stages. A native select keeps it quick on a phone. */
export function StageControl({ id, stage, title, onBoard, signedIn }: { id: string; stage: StageName | null; title: string; onBoard?: boolean; signedIn: boolean }) {
  const { run, busy, error } = useAction();
  if (!signedIn) return null;
  return (
    <div>
      {stage === null ? (
        <Button look={onBoard ? 'board' : 'secondary'} busy={busy} aria-label={`Save ${title}`} onClick={() => run(() => api('/api/me/listings', 'POST', { listingId: id, stage: 'saved' }))}>
          <Bookmark aria-hidden="true" /> Save
        </Button>
      ) : (
        <select
          aria-label={`Stage of ${title}`} value={stage} disabled={busy}
          onChange={(e) => {
            const v = e.target.value;
            void run(() => (v === 'remove' ? api('/api/me/listings', 'DELETE', { listingId: id }) : api('/api/me/listings', 'POST', { listingId: id, stage: v })));
          }}
          className={cn('min-h-10 w-36 cursor-pointer rounded-md px-3 pt-0.5 font-semibold disabled:opacity-60', onBoard ? 'bg-board-raise text-sign' : 'border border-line bg-surface')}
        >
          {Object.entries(STAGE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          <option value="remove">Remove from my list</option>
        </select>
      )}
      {error && <p role="alert" className={cn('mt-1 text-sm', onBoard ? 'text-board-stop' : 'text-stop')}>{error}</p>}
    </div>
  );
}
