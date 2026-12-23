import { nullSenders, type Senders } from './types';

/** Single hook for the tick route. A5 swaps this to return realSenders(). */
export function getSenders(): Senders {
  return nullSenders;
}
