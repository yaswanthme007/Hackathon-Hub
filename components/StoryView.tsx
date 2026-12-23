import { Fragment, type ReactNode } from 'react';
import type { Block, Inline } from '@/lib/vault/story';

const text = (c: Inline[]): ReactNode => c.map((x, i) => (
  <Fragment key={i}>
    {x.t === 'text' ? x.v : x.t === 'code' ? <code className="rounded bg-floor px-1 font-mono text-[0.9em] break-words">{x.v}</code>
      : x.t === 'b' ? <strong>{text(x.c)}</strong> : x.t === 'i' ? <em>{text(x.c)}</em>
      : <a href={x.href} target="_blank" rel="noopener noreferrer nofollow" className="break-words text-link underline underline-offset-2">{text(x.c)}</a>}
  </Fragment>
));

/** A team's own write-up. It arrives as plain blocks, so nothing from outside is rendered as markup. */
export function StoryView({ blocks }: { blocks: Block[] }) {
  return (
    <div className="max-w-prose space-y-3 break-words">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': return b.level <= 2 ? <h3 key={i} className="pt-4 text-lg font-bold leading-snug first:pt-0">{text(b.c)}</h3> : <h4 key={i} className="pt-2 font-bold first:pt-0">{text(b.c)}</h4>;
          case 'p': return <p key={i}>{text(b.c)}</p>;
          case 'code': return <pre key={i} tabIndex={0} className="overflow-x-auto rounded-md border border-line bg-floor p-3 font-mono text-sm">{b.v}</pre>;
          case 'quote': return <blockquote key={i} className="border-l-4 border-line pl-4 text-muted"><StoryView blocks={b.c} /></blockquote>;
          case 'list': {
            const items = b.items.map((it, j) => <li key={j}>{it.length === 1 && it[0].t === 'p' ? text(it[0].c) : <StoryView blocks={it} />}</li>);
            return b.ordered ? <ol key={i} start={b.start} className="list-decimal space-y-1 pl-6">{items}</ol> : <ul key={i} className="list-disc space-y-1 pl-6">{items}</ul>;
          }
          // eslint-disable-next-line @next/next/no-img-element -- pictures come from any repository, so the image optimiser cannot be allowed for them
          case 'img': return <img key={i} src={b.src} alt={b.alt} loading="lazy" referrerPolicy="no-referrer" className="max-h-[28rem] max-w-full rounded-md border border-line" />;
          case 'table': return (
            <div key={i} tabIndex={0} className="overflow-x-auto">
              <table className="text-left text-[0.9375rem]">
                <thead><tr>{b.head.map((h, j) => <th key={j} className="border-b border-line py-1.5 pr-5 font-bold">{text(h)}</th>)}</tr></thead>
                <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((x, k) => <td key={k} className="border-b border-line py-1.5 pr-5 align-top">{text(x)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
      })}
    </div>
  );
}
