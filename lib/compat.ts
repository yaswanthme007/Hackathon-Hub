import type { Listing } from '@/lib/db/schema';
import type { PipelineResponse } from '@/lib/pipeline/queries';
import type {
  ApplicationStatus, ChatLink, Hackathon, Stage, UserHackathonRow, UserStats, UserTrackedHackathon,
} from '@/types';

/** Old two-state UI status for a pipeline stage; later stages are read-only (null). */
export function stageToOldStatus(stage: Stage): 'shortlisted' | 'registered' | null {
  if (stage === 'saved') return 'shortlisted';
  if (stage === 'applied') return 'registered';
  return null;
}

export function oldStatusToStage(s: 'registered' | 'shortlisted'): Stage {
  return s === 'registered' ? 'applied' : 'saved';
}

/** Never downgrade a row that is past "applied". */
export function canToggle(stage: Stage | undefined): boolean {
  return stage === undefined || stage === 'saved' || stage === 'applied';
}

const STAGE_TO_APP: Record<Stage, ApplicationStatus> = {
  saved: 'shortlisted',
  applied: 'applied',
  shortlisted: 'org_shortlisted',
  accepted: 'accepted',
  rejected: 'rejected',
};

export function stageToApplicationStatus(stage: Stage): ApplicationStatus {
  return STAGE_TO_APP[stage];
}

export function applicationStatusToStage(s: ApplicationStatus): Stage {
  return (Object.keys(STAGE_TO_APP) as Stage[]).find((k) => STAGE_TO_APP[k] === s)!;
}

// Over JSON, Date columns arrive as ISO strings; accept both.
type D = Date | string | null | undefined;
const iso = (d: D): string | null => (d == null ? null : d instanceof Date ? d.toISOString() : d);

function toHackathon(l: Listing): Hackathon {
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
    created_at: iso(l.firstSeenAt) ?? '',
    updated_at: iso(l.updatedAt) ?? '',
  };
}

export function pipelineToDashboard(p: PipelineResponse): {
  stats: UserStats;
  registered: UserHackathonRow[];
  shortlisted: UserHackathonRow[];
  tracked: UserTrackedHackathon[];
} {
  const registered: UserHackathonRow[] = [];
  const shortlisted: UserHackathonRow[] = [];
  const tracked: UserTrackedHackathon[] = [];
  for (const it of p.items) {
    const l = it.listing;
    const old = stageToOldStatus(it.stage);
    if (l.source !== 'manual' && old) {
      const row: UserHackathonRow = {
        status: old,
        hackathon_id: l.id,
        chat_links: it.chatLinks as ChatLink[],
        created_at: it.createdAt,
        hackathons: toHackathon(l),
      };
      (old === 'registered' ? registered : shortlisted).push(row);
    } else {
      tracked.push({
        id: l.id,
        user_id: '',
        title: l.title,
        url: l.url,
        organizer: l.organizer,
        platform: l.source,
        registration_deadline: iso(l.registrationDeadline),
        start_date: iso(l.startsAt),
        end_date: iso(l.endsAt),
        prize_amount: l.prizeText,
        mode: l.mode ?? 'online',
        location: l.location,
        tags: l.tags,
        description: l.description,
        image_url: l.imageUrl,
        application_status: stageToApplicationStatus(it.stage),
        chat_links: it.chatLinks as ChatLink[],
        notes: it.notes,
        created_at: it.createdAt,
        updated_at: iso(l.updatedAt) ?? it.createdAt,
      });
    }
  }
  const stats = {
    registered: registered.length,
    shortlisted: shortlisted.length,
    tracked: tracked.length,
    total: registered.length + shortlisted.length + tracked.length,
  };
  return { stats, registered, shortlisted, tracked };
}
