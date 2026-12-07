import type { ListingInput, Source } from '@/lib/listings/types';
import { fetchDevfolio } from './devfolio';
import { fetchDevpost } from './devpost';
import { fetchHackerEarth } from './hackerearth';
import { fetchUnstop } from './unstop';

export const SCRAPERS: Record<Source, () => Promise<ListingInput[]>> = {
  unstop: fetchUnstop,
  devfolio: fetchDevfolio,
  devpost: fetchDevpost,
  hackerearth: fetchHackerEarth,
};
