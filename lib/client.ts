/** JSON call from the browser to our own API. Throws an Error with a sentence that can be shown as is. */
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401) throw new Error('You are signed out. Sign in and try again.');
  if (!res.ok) throw new Error(data.error ?? `That did not work (error ${res.status}). Try again.`);
  return data as T;
}
