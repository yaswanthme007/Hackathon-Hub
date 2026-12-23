import type { Db } from '@/lib/jobs/heartbeat';

/**
 * Change alerts (deadline moved / new round / results posted) — implemented in Task A6.
 * Returns the number of notification rows queued. No-op stub until then.
 */
export async function queueChangeAlerts(_db: Db, _since: Date): Promise<number> {
  return 0;
}
