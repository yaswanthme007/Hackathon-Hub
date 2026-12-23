import { expect, it } from 'vitest';
import { decodeEntities } from '@/lib/text/entities';
import { htmlToText, stripHtml } from '@/lib/scrapers/util';

it('decodes named and numbered characters once', () => {
  expect(decodeEntities('13&ndash;14 Feb &times; Caf&eacute; &Eacute;cole &#8377;5 &#x20B9;6 &rsquo;')).toBe('13–14 Feb × Café École ₹5 ₹6 ’');
  expect(decodeEntities('&amp;lt;b&amp;gt; &unknown; &#0; &#xD800;')).toBe('&lt;b&gt; &unknown;    ');
});
it('stripHtml gives one line, htmlToText keeps paragraphs and lists', () => {
  const html = '<p>Prize:&nbsp;<b>&#8377;5 lakh</b></p><ul><li>One</li><li>Two &amp; more</li></ul><br><br><br><p>End</p>';
  expect(stripHtml(html)).toBe('Prize: ₹5 lakh One Two & more End');
  expect(htmlToText(html)).toBe('Prize: ₹5 lakh\n• One\n• Two & more\n\nEnd');
  expect(htmlToText('  <p> </p> ')).toBeNull();
  expect(htmlToText(5)).toBeNull();
});
