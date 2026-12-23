'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';

export type PushState = 'loading' | 'on' | 'off' | 'blocked' | 'unsupported' | 'needs-install' | 'no-keys';
type PrefsResponse = { channels: { push: boolean }; vapidKey: string | null };

const keyBytes = (k: string) => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function detect(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    // iPhones only allow notifications for apps added to the Home Screen.
    return /iPhone|iPad/.test(navigator.userAgent) ? 'needs-install' : 'unsupported';
  }
  if (!(await api<PrefsResponse>('/api/me/notification-prefs')).channels.push) return 'no-keys';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export function usePush() {
  const [state, setState] = useState<PushState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    detect().then((s) => live && setState(s), () => live && setState('unsupported'));
    return () => { live = false; };
  }, []);

  const wrap = useCallback(async (fn: () => Promise<PushState>) => {
    setBusy(true);
    setError(null);
    try {
      setState(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  const turnOn = () => wrap(async () => {
    if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
    const { vapidKey } = await api<PrefsResponse>('/api/me/notification-prefs');
    if (!vapidKey) return 'no-keys';
    await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) });
    const { endpoint, keys } = sub.toJSON();
    await api('/api/me/push-subscriptions', 'POST', { endpoint, keys });
    return 'on';
  });
  const turnOff = () => wrap(async () => {
    const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
    if (sub) {
      await api('/api/me/push-subscriptions', 'DELETE', { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    return 'off';
  });
  return { state, busy, error, turnOn, turnOff };
}
