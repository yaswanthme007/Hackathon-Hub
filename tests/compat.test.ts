import { describe, it, expect } from 'vitest';
import {
  stageToOldStatus, oldStatusToStage, canToggle,
  stageToApplicationStatus, applicationStatusToStage, pipelineToDashboard,
} from '@/lib/compat';
import type { Stage } from '@/types';

const STAGES: Stage[] = ['saved', 'applied', 'shortlisted', 'accepted', 'rejected'];

describe('stage <-> old status', () => {
  it('maps saved/applied and hides later stages', () => {
    expect(stageToOldStatus('saved')).toBe('shortlisted');
    expect(stageToOldStatus('applied')).toBe('registered');
    expect(stageToOldStatus('shortlisted')).toBeNull();
    expect(stageToOldStatus('accepted')).toBeNull();
    expect(stageToOldStatus('rejected')).toBeNull();
  });
  it('inverse and round trip', () => {
    expect(oldStatusToStage('shortlisted')).toBe('saved');
    expect(oldStatusToStage('registered')).toBe('applied');
    for (const s of ['saved', 'applied'] as Stage[]) {
      expect(oldStatusToStage(stageToOldStatus(s)!)).toBe(s);
    }
  });
});

describe('canToggle', () => {
  it('allows undefined, saved, applied only', () => {
    expect(canToggle(undefined)).toBe(true);
    expect(canToggle('saved')).toBe(true);
    expect(canToggle('applied')).toBe(true);
    expect(canToggle('shortlisted')).toBe(false);
    expect(canToggle('accepted')).toBe(false);
    expect(canToggle('rejected')).toBe(false);
  });
});

describe('stage <-> application status', () => {
  it('maps each stage', () => {
    expect(stageToApplicationStatus('saved')).toBe('shortlisted');
    expect(stageToApplicationStatus('applied')).toBe('applied');
    expect(stageToApplicationStatus('shortlisted')).toBe('org_shortlisted');
    expect(stageToApplicationStatus('accepted')).toBe('accepted');
    expect(stageToApplicationStatus('rejected')).toBe('rejected');
  });
  it('round trips', () => {
    for (const s of STAGES) expect(applicationStatusToStage(stageToApplicationStatus(s))).toBe(s);
  });
});

const listing = (id: string, source: string, over: Record<string, unknown> = {}) => ({
  id, kind: 'hackathon', source, externalId: id, url: `https://x.test/${id}`, title: `T-${id}`,
  description: null, imageUrl: null, organizer: null, prizeText: null, prizeUsd: null,
  tags: [], domains: [], mode: null, location: null, city: null, country: null,
  timezone: 'Asia/Kolkata', participants: null,
  registrationDeadline: null, startsAt: null, endsAt: new Date('2026-01-02T00:00:00Z'),
  winnersAnnounced: false, createdBy: null, contentHash: null, analysisStatus: 'pending',
  analyzedAt: null, search: null,
  firstSeenAt: new Date('2026-01-01T00:00:00Z'), lastSeenAt: new Date(), updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...over,
});
const item = (id: string, source: string, stage: Stage) => ({
  listing: listing(id, source), stage, notes: null, chatLinks: [], muted: false,
  createdAt: '2026-01-03T00:00:00.000Z',
});

describe('pipelineToDashboard', () => {
  it('splits rows into lists and tracked', () => {
    const p = {
      items: [
        item('a', 'devpost', 'saved'),
        item('b', 'unstop', 'applied'),
        item('c', 'manual', 'applied'),
        item('d', 'devfolio', 'shortlisted'),
        item('e', 'devpost', 'accepted'),
      ],
      stats: { saved: 1, applied: 2, shortlisted: 1, accepted: 1, rejected: 0, total: 5 },
    } as never;
    const d = pipelineToDashboard(p);
    expect(d.shortlisted.map((r) => r.hackathon_id)).toEqual(['a']);
    expect(d.registered.map((r) => r.hackathon_id)).toEqual(['b']);
    expect(d.registered[0].status).toBe('registered');
    expect(d.shortlisted[0].hackathons.title).toBe('T-a');
    expect(d.tracked.map((t) => [t.id, t.application_status])).toEqual([
      ['c', 'applied'], ['d', 'org_shortlisted'], ['e', 'accepted'],
    ]);
    expect(d.stats).toEqual({ registered: 1, shortlisted: 1, tracked: 3, total: 5 });
  });
  it('tolerates JSON-serialised dates (strings)', () => {
    const it0 = item('a', 'devpost', 'saved');
    const json = JSON.parse(JSON.stringify({ items: [it0], stats: {} }));
    const d = pipelineToDashboard(json);
    expect(d.shortlisted[0].hackathons.end_date).toBe('2026-01-02T00:00:00.000Z');
  });
});
