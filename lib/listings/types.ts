export const SOURCE_NAMES = [
  'unstop', 'devfolio', 'devpost', 'hackerearth', 'mlh', 'hackclub', 'meetup', 'luma', 'watchlist',
] as const;
export type Source = (typeof SOURCE_NAMES)[number];
export type Mode = 'online' | 'offline' | 'hybrid';

export interface ListingInput {
  source: Source;
  externalId: string;
  url: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  organizer: string | null;
  prizeText: string | null;
  tags: string[];
  mode: Mode;
  location: string | null;
  city: string | null;
  country: string | null;
  participants: number;
  registrationDeadline: Date | null;
  startsAt: Date | null;
  endsAt: Date | null;
  winnersAnnounced: boolean | null;
  kind?: 'hackathon' | 'event';
  /** Longer plain text from the listing; read by scoring and the AI review, never shown in full. */
  detail?: string | null;
  /** Total cash in rupees when the source states it as data. */
  prizeInr?: number | null;
  /** A job, internship or interview is listed as a prize. */
  career?: boolean;
  /** When registration usually opens, for programmes that are not open yet. Always an estimate. */
  opensExpectedAt?: Date | null;
}
