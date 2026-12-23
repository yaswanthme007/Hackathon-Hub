import type { ListingInput, Source } from '@/lib/listings/types';
import { fetchWatchlist } from '@/lib/watchlist/data';
import { fetchDevfolio } from './devfolio';
import { fetchDevpost } from './devpost';
import { fetchLuma, fetchMeetup } from './events';
import { fetchHackClub } from './hackclub';
import { fetchHackerEarth } from './hackerearth';
import { fetchMlh } from './mlh';
import { fetchUnstop } from './unstop';

export const SCRAPERS: Record<Source, () => Promise<ListingInput[]>> = {
  unstop: fetchUnstop,
  devfolio: fetchDevfolio,
  devpost: fetchDevpost,
  hackerearth: fetchHackerEarth,
  mlh: fetchMlh,
  hackclub: fetchHackClub,
  meetup: fetchMeetup,
  luma: fetchLuma,
  watchlist: () => fetchWatchlist(),
};
