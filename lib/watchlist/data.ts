import type { ListingInput } from '@/lib/listings/types';

type Programme = {
  id: string;
  title: string;
  organizer: string;
  url: string;
  about: string;
  /** Published by the organiser. */
  closes?: string;
  opens?: string;
  /** Our estimate from past years; shown as such. */
  usuallyOpens?: string;
  career?: boolean;
  mode?: ListingInput['mode'];
};

// Checked 2026-12-23. Only add a `closes`/`opens` date that the organiser has published.
export const PROGRAMMES: Programme[] = [
  {
    id: 'imagine-cup-2027', title: 'Microsoft Imagine Cup 2027', organizer: 'Microsoft',
    url: 'https://imaginecup.microsoft.com/support/faq',
    about: 'Global startup competition with a student startup category. Your startup must be a registered company and use Azure. Read the official rules before you start.',
    closes: '2027-02-28T23:59:00Z',
  },
  {
    id: 'gsoc-2027', title: 'Google Summer of Code 2027', organizer: 'Google',
    url: 'https://developers.google.com/open-source/gsoc/timeline',
    about: 'Paid open-source work with a mentor, about three months from May. Applications run 15 to 30 March 2027. Pick an organisation and start contributing before then.',
    opens: '2027-03-15T18:00:00Z', closes: '2027-03-30T18:00:00Z', career: true,
  },
  {
    id: 'flipkart-grid-9', title: 'Flipkart GRiD 9.0', organizer: 'Flipkart',
    url: 'https://unstop.com/hackathons', about: 'Flipkart campus challenge. The last two editions opened in mid to late June and led to internship and job interviews. No 2027 dates published yet.',
    usuallyOpens: '2027-06-15T03:30:00Z', career: true,
  },
  {
    id: 'amazon-ml-2027', title: 'Amazon ML Challenge 2027', organizer: 'Amazon',
    url: 'https://unstop.com/hackathons', about: 'Machine learning hackathon for engineering students. In 2026 the top 50 teams got interviews for Applied Scientist internships. It usually opens in August or September. No 2027 dates published yet.',
    usuallyOpens: '2027-08-25T03:30:00Z', career: true,
  },
];

export async function fetchWatchlist(now = new Date()): Promise<ListingInput[]> {
  const d = (s?: string) => (s ? new Date(s) : null);
  return PROGRAMMES.filter((p) => !p.closes || new Date(p.closes) > now).map((p) => ({
    source: 'watchlist' as const, externalId: p.id, url: p.url, title: p.title, description: p.about, detail: p.about,
    imageUrl: null, organizer: p.organizer, prizeText: null, tags: [], mode: p.mode ?? 'online', location: null, city: null,
    country: null, participants: 0, registrationDeadline: d(p.closes), startsAt: d(p.opens), endsAt: null, winnersAnnounced: null,
    career: p.career ?? false, opensExpectedAt: d(p.usuallyOpens),
  }));
}
