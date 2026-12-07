export type Source = 'unstop' | 'devfolio' | 'devpost' | 'hackerearth';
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
}
