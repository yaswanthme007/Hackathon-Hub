import type { Listing } from '@/lib/db/schema';
import type { Hackathon } from '@/types';

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function toLegacyHackathon(l: Listing): Hackathon {
  return {
    id: l.id,
    title: l.title,
    description: l.description,
    image_url: l.imageUrl,
    source: l.source,
    source_url: l.url,
    organizer: l.organizer,
    registration_deadline: iso(l.registrationDeadline),
    start_date: iso(l.startsAt),
    end_date: iso(l.endsAt),
    prize_amount: l.prizeText,
    tags: l.tags,
    mode: l.mode ?? 'online',
    location: l.location,
    participants_count: l.participants ?? 0,
    created_at: l.firstSeenAt.toISOString(),
    updated_at: l.updatedAt.toISOString(),
  };
}
