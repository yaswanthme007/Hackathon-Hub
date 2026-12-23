import { realSenders } from './senders';
import type { Senders } from './types';

export function getSenders(): Senders {
  return realSenders();
}
