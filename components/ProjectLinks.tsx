import type { WinnerCard } from '@/lib/vault/queries';
import { readLabel } from '@/lib/vault/show';

export function ProjectLinks({ links }: { links: WinnerCard['links'] }) {
  const all = [[links.project ? readLabel(links.project) : '', links.project], ['Announcement', links.announcement], ['Code', links.github], ['Demo', links.demo], ['Video', links.video]]
    .filter((x): x is [string, string] => !!x[1] && /^https?:/.test(x[1]));
  return all.map(([t, u]) => <a key={t} href={u} target="_blank" rel="noopener noreferrer" className="py-1 text-[0.9375rem] font-semibold text-link hover:underline">{t}</a>);
}
