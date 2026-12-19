import * as cheerio from 'cheerio';

/**
 * Czechia (mzv.gov.cz): what one country's "cestování" page says about warnings, or null
 * when the response is not positively that country's page.
 *
 * Until 2026-12-18 a page with no warning links was level 1, whatever the page was: an error
 * page answered with 200, the ministry's homepage, a page whose warning list failed to
 * render. The 199 live pages of 2026-12-18 fall in three groups:
 *   108  `#varovani` holds the ministry's own sentence "Nebylo nalezeno žádné aktuální
 *        upozornění nebo varování pro cesty." -> calm, the only road to level 1;
 *    84  `#varovani .article_list_varovani` links to warning articles -> read the articles;
 *     6  `#varovani` is there, the list is EMPTY and the sentence is missing (Cameroon,
 *        China, Italy, Serbia, Chile, Panama) -> the page says nothing either way: null.
 *        The old code published level 1 for these, Cameroon included.
 * Identity: the page's own section menu (`#submenu`) links to the path that was requested,
 * so another country's page, a hub or the homepage is not taken for this country's.
 */
export type CzPageVerdict =
  | { kind: 'calm' }
  | { kind: 'warnings'; links: string[] };

const CZ_NO_WARNING = /nebylo nalezeno žádné aktuální upozornění nebo varování/i;

/**
 * @param html         the response body
 * @param expectedPath the path that was requested, e.g.
 *                     /jnp/cz/encyklopedie_statu/evropa/rakousko/cestovani/index.html
 */
export function classifyCzPage(html: string, expectedPath: string): CzPageVerdict | null {
  const $ = cheerio.load(html);
  const section = $('#varovani');
  if (section.length !== 1) return null;
  const ownsPath = $('#submenu a')
    .map((_, el) => $(el).attr('href'))
    .get()
    .some((href) => href === expectedPath);
  if (!ownsPath) return null;

  const links = section
    .find('.article_list_varovani a')
    .map((_, el) => $(el).attr('href'))
    .get()
    .filter((href): href is string => Boolean(href));
  if (links.length > 0) return { kind: 'warnings', links };
  if (CZ_NO_WARNING.test(section.text().replace(/\s+/g, ' '))) return { kind: 'calm' };
  return null;
}
