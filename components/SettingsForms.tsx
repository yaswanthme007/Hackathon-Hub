'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import type { Prefs } from '@/lib/notify/types';
import { Button } from '@/components/ui/Button';
import { Field, fieldClass } from '@/components/ui/Field';
import { usePush, type PushState } from './push';
import { useAction } from './useAction';

const OFFSETS = [[10080, '7 days'], [4320, '3 days'], [1440, '1 day'], [720, '12 hours'], [180, '3 hours'], [60, '1 hour']] as const;
const DEVICE: Record<PushState, string> = {
  loading: 'Checking this device.', on: 'This device gets notifications.', off: 'This device does not get notifications yet.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser settings, then reload.',
  unsupported: 'This browser cannot show notifications. Try Chrome, Edge or Firefox.',
  'needs-install': 'On iPhone, tap Share, then Add to Home Screen, and open the app from there.',
  'no-keys': 'Notifications are not set up on the server yet.',
};
const Failed = ({ children }: { children: string | null }) => (children ? <p role="alert" className="mt-2 text-sm text-stop">{children}</p> : null);
const toTime = (m: number | null) => (m === null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function ThisDevice() {
  const { state, busy, error, turnOn, turnOff } = usePush();
  const [note, setNote] = useState<string | null>(null);
  const test = async () => {
    try {
      const r = await api<{ sent: number }>('/api/me/push/test', 'POST');
      setNote(r.sent ? 'Sent. It should show up in a few seconds.' : 'No device received it. Turn notifications off and on again.');
    } catch (e) {
      setNote((e as Error).message);
    }
  };
  return (
    <div className="mb-6 rounded-lg border border-line bg-surface p-4">
      <p className="font-semibold">{DEVICE[state]}</p>
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        {state === 'off' && <Button busy={busy} onClick={turnOn}>Turn on notifications</Button>}
        {state === 'on' && <><Button look="secondary" onClick={test}>Send a test</Button><Button look="secondary" busy={busy} onClick={turnOff}>Turn off on this device</Button></>}
      </div>
      {note && <p role="status" className="mt-2 text-sm text-muted">{note}</p>}
      <Failed>{error}</Failed>
    </div>
  );
}

export function ReminderSettings({ prefs, emailReady }: { prefs: Prefs; emailReady: boolean }) {
  const { run, busy, error } = useAction();
  const [v, setV] = useState({ offsetsMin: prefs.offsetsMin, push: prefs.push, email: prefs.email, quiet: prefs.quietStart !== null, from: toTime(prefs.quietStart ?? 1380), to: toTime(prefs.quietEnd ?? 420) });
  const [saved, setSaved] = useState(false);
  const set = (p: Partial<typeof v>) => { setV({ ...v, ...p }); setSaved(false); };
  const box = 'size-5 accent-[var(--ink)]';
  return (
    <>
      <ThisDevice />
      <form className="space-y-6" onSubmit={async (e) => {
        e.preventDefault();
        setSaved(await run(() => api('/api/me/notification-prefs', 'PUT', { offsetsMin: v.offsetsMin, push: v.push, email: v.email, quietStart: v.quiet ? toMin(v.from) : null, quietEnd: v.quiet ? toMin(v.to) : null })));
      }}>
        <fieldset>
          <legend className="mb-2 font-bold">Remind me before a date</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {OFFSETS.map(([m, label]) => (
              <label key={m} className="flex items-center gap-2"><input type="checkbox" className={box} checked={v.offsetsMin.includes(m)} disabled={!v.offsetsMin.includes(m) && v.offsetsMin.length >= 5}
                onChange={(e) => set({ offsetsMin: e.target.checked ? [...v.offsetsMin, m] : v.offsetsMin.filter((x) => x !== m) })} />{label}</label>
            ))}
          </div>
          {!v.offsetsMin.length && <p className="mt-2 text-sm text-stop">Pick at least one.</p>}
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-bold">Send them to</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <label className="flex items-center gap-2"><input type="checkbox" className={box} checked={v.push} onChange={(e) => set({ push: e.target.checked })} />My devices</label>
            <label className="flex items-center gap-2"><input type="checkbox" className={box} checked={v.email} disabled={!emailReady && !v.email} onChange={(e) => set({ email: e.target.checked })} />Email{!emailReady && <span className="text-muted">(not set up yet)</span>}</label>
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-bold">Quiet hours</legend>
          <label className="flex items-center gap-2"><input type="checkbox" className={box} checked={v.quiet} onChange={(e) => set({ quiet: e.target.checked })} />Hold notifications at night</label>
          {v.quiet && <div className="mt-3 flex max-w-xs gap-3"><Field label="From"><input type="time" required value={v.from} onChange={(e) => set({ from: e.target.value })} className={fieldClass} /></Field><Field label="Until"><input type="time" required value={v.to} onChange={(e) => set({ to: e.target.value })} className={fieldClass} /></Field></div>}
        </fieldset>
        <div className="flex items-center gap-3"><Button type="submit" busy={busy} disabled={!v.offsetsMin.length}>Save changes</Button>{saved && <span role="status" className="font-semibold text-go">Changes saved</span>}</div>
        <Failed>{error}</Failed>
      </form>
    </>
  );
}

export function TokenSettings({ tokens, url }: { tokens: { id: string; name: string; lastUsed: string | null }[]; url: string }) {
  const { run, busy, error } = useAction();
  const [fresh, setFresh] = useState<string | null>(null);
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line empty:hidden">
        {tokens.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{t.name}</b> <span className="text-muted">{t.lastUsed ? `last used ${t.lastUsed}` : 'never used'}</span></span>
            <Button look="quiet" className="px-2" busy={busy} aria-label={`Remove key ${t.name}`} onClick={() => run(() => api('/api/me/tokens', 'DELETE', { id: t.id }))}>Remove</Button>
          </li>
        ))}
      </ul>
      <form className="mt-4 flex max-w-md items-end gap-2" onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const name = new FormData(form).get('name');
        await run(async () => { setFresh((await api<{ token: string }>('/api/me/tokens', 'POST', { name })).token); form.reset(); });
      }}>
        <Field label="New key for" className="flex-1"><input name="name" required maxLength={60} placeholder="My laptop" className={fieldClass} /></Field>
        <Button type="submit" busy={busy}>Create key</Button>
      </form>
      <Failed>{error}</Failed>
      {fresh && (
        <div className="mt-4 rounded-lg border-2 border-sign bg-surface p-4">
          <p className="font-bold">Copy this now. It is shown only once.</p>
          <p className="mt-1">Save it as a file named <b>.hackhub.json</b> in your user folder:</p>
          <pre className="mt-2 overflow-x-auto rounded-md bg-floor p-3 text-sm">{JSON.stringify({ url, token: fresh }, null, 2)}</pre>
          <Button look="secondary" className="mt-3" onClick={() => navigator.clipboard.writeText(JSON.stringify({ url, token: fresh }, null, 2))}>Copy</Button>
        </div>
      )}
      <p className="mt-4 max-w-prose text-muted">A project reports when its folder has a STATUS.md file. Run <code className="text-ink">node scripts/hub-report.mjs</code> with the project folder to send one now, or add it as a Claude Code Stop hook to send it after every reply.</p>
    </div>
  );
}

export function RefreshButton() {
  const { run, busy, error } = useAction();
  const [note, setNote] = useState<string | null>(null);
  return (
    <div>
      <Button look="secondary" busy={busy} onClick={() => run(async () => {
        setNote(null);
        const r = await api<{ found: number; failed: number }>('/api/me/refresh', 'POST');
        setNote(`${r.found} found.${r.failed ? ` ${r.failed} sites failed.` : ''}`);
      })}>{busy ? 'Checking, this takes about a minute' : 'Check all sites now'}</Button>
      {note && <p role="status" className="mt-2 text-muted">{note}</p>}
      <Failed>{error}</Failed>
    </div>
  );
}
