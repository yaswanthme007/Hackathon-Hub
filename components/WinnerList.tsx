import type { WinnerCard } from '@/lib/vault/queries';

const ORDINAL = ['', '1st', '2nd', '3rd'];

export function WinnerList({ items }: { items: WinnerCard[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((w) => {
        const place = w.place && !w.suspectPlace ? `${ORDINAL[w.place] ?? `${w.place}th`} place` : 'Winner';
        const links = [['Project page', w.links.project], ['Code', w.links.github], ['Demo', w.links.demo], ['Video', w.links.video]].filter((x): x is [string, string] => !!x[1] && /^https?:/.test(x[1]));
        return (
          <li key={w.uid} className="py-4">
            <h3 className="text-lg font-bold leading-snug">{w.title}</h3>
            {w.tagline && <p className="max-w-prose">{w.tagline}</p>}
            <p className="mt-1 text-sm text-muted">{[place, w.hackathonName && `at ${w.hackathonName}`, w.year && `in ${w.year}`].filter(Boolean).join(' ')}{w.prizeLabel ? `. ${w.prizeLabel}` : ''}</p>
            {w.tags.length > 0 && <p className="text-sm text-muted">Built with {w.tags.slice(0, 6).join(', ')}</p>}
            {links.length > 0 && <p className="mt-1 flex flex-wrap gap-x-4">{links.map(([t, u]) => <a key={t} href={u} target="_blank" rel="noopener noreferrer" className="py-1 text-[0.9375rem] font-semibold text-link hover:underline">{t}</a>)}</p>}
          </li>
        );
      })}
    </ul>
  );
}
