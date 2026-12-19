import * as cheerio from 'cheerio';
import type { UnifiedLevel } from '../normalize/advisory-levels.js';

/**
 * Sweden (regeringen.se, "UD avråder"): the index of countries the Foreign Ministry advises
 * against, and the level stated on one country's page.
 *
 * The old fetcher read https://www.regeringen.se/uds-reseinformation/ud-avraader/ (404 since
 * the section moved to /ud-avrader/) and took the level from the text around a country name,
 * defaulting to 1. The index only links to the per-country pages; the advice is on those.
 *
 * Sweden publishes a page only for a country it advises against, so there is no level 1
 * here: a country without a page gets no row, and a page whose sentence cannot be read is
 * null. Levels, from the ministry's own "Nivåer av avrådan":
 *   4  "avråder från alla resor till <country>" (also "hela landet", "övriga delar av ...")
 *   3  "avråder från icke nödvändiga resor till <country>"
 *   2  either of them about named provinces, border strips or regions only
 * A page is recognised by its canonical URL (the one requested) and an h1 of the form
 * "<name> - avrådan" carrying the name the index used for the link. The text is cut at
 * "Föregående avrådan" (the superseded advice, kept on the page) and at the "Nivåer av
 * avrådan" explainer, which repeats both phrases on every page.
 */

export const SE_INDEX_URL = 'https://www.regeringen.se/ud-avrader/';
const SE_BASE = 'https://www.regeringen.se';
const SE_TITLE = /^(.+?)\s*[-–]\s*avrådan$/i;

export interface SeCountryLink {
  /** The ministry's Swedish name, e.g. "Elfenbenskusten", "Ryska Federationen (Ryssland)". */
  name: string;
  url: string;
}

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** Country links of the index page; [] when the response is not the index. */
export function parseSeIndex(html: string): SeCountryLink[] {
  const $ = cheerio.load(html);
  if ($('link[rel="canonical"]').attr('href') !== SE_INDEX_URL) return [];
  if (clean($('h1').first().text()) !== 'UD avråder') return [];
  const links: SeCountryLink[] = [];
  $('main a[href^="/ud-avrader/"]').each((_, el) => {
    const m = SE_TITLE.exec(clean($(el).text()));
    const href = $(el).attr('href');
    if (!m || !href) return;
    const url = `${SE_BASE}${href}`;
    if (!links.some((l) => l.url === url)) links.push({ name: m[1].trim(), url });
  });
  return links;
}

/** "Ryska Federationen (Ryssland)" -> ["Ryska Federationen", "Ryssland"]. */
export function seTitleNames(name: string): string[] {
  const names = [name.replace(/\s*\([^)]*\)\s*/g, ' ').trim()];
  for (const m of name.matchAll(/\(([^)]+)\)/g)) names.push(m[1].trim());
  return names.filter(Boolean);
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Does the object of "resor till ..." name the country as a whole? */
export function isSeWholeCountryObject(object: string, names: readonly string[]): boolean {
  const obj = clean(object).toLowerCase().replace(/^till\s+/, '');
  const alt = names.map((n) => escapeRegex(n.toLowerCase())).join('|');
  if (!alt) return false;
  const whole = `(?:hela\\s+)?(?:landet|${alt})`;
  const rest = `(?:övriga|resterande)\\s+(?:delar\\s+av\\s+)?(?:landet|${alt})`;
  return new RegExp(`^(?:${whole}|${rest})(?=$|[\\s,.;:(])`).test(obj);
}

/** The level stated by one page's current-advice text, or null when no sentence is readable. */
export function seAdviceLevel(text: string, names: readonly string[]): UnifiedLevel | null {
  let level = 0;
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (!/avråd/i.test(sentence) || /avråder\s+inte/i.test(sentence)) continue;
    const verdict = /(alla|icke[- ]?nödvändiga)\s+resor\s*([^.]*)/gi;
    let m: RegExpExecArray | null;
    while ((m = verdict.exec(sentence)) !== null) {
      const object = m[2].split(/\s+samt\s+från\s+|,\s+från\s+vilka\s+/i)[0];
      const national = isSeWholeCountryObject(object, names);
      const stated = m[1].toLowerCase() === 'alla' ? 4 : 3;
      level = Math.max(level, national ? stated : 2);
      // "alla resor till X samt från alla resor inom ...": look at the next verdict too.
      verdict.lastIndex = m.index + m[1].length;
    }
  }
  return level === 0 ? null : (level as UnifiedLevel);
}

/**
 * @param html        the response body
 * @param expectedUrl the URL that was requested (from parseSeIndex)
 * @param name        the name the index used for this link
 */
export function classifySePage(html: string, expectedUrl: string, name: string): UnifiedLevel | null {
  const $ = cheerio.load(html);
  if ($('link[rel="canonical"]').attr('href') !== expectedUrl) return null;
  const title = SE_TITLE.exec(clean($('h1').first().text()));
  if (!title || title[1].trim().toLowerCase() !== name.toLowerCase()) return null;
  const main = $('main');
  if (main.length !== 1) return null;
  main.find('script,style').remove();
  const withBreaks = (main.html() ?? '').replace(/<\/(?:p|li|h[1-6]|div|td)>|<br\s*\/?>/gi, '. ');
  let text = clean(cheerio.load(`<div>${withBreaks}</div>`)('div').first().text());
  for (const marker of [/Föregående avrådan/i, /Nivåer av avrådan/i]) {
    const at = text.search(marker);
    if (at >= 0) text = text.slice(0, at);
  }
  return seAdviceLevel(text, seTitleNames(name));
}

/**
 * The ministry's Swedish names that differ from the English ones (the 2026-12-19 index).
 * A name that is neither here nor an English country name is skipped and logged, so a new
 * entry on the index shows up in the run instead of being guessed.
 */
export const SE_NAME_ISO3: Readonly<Record<string, string>> = {
  algeriet: 'DZA', armenien: 'ARM', azerbajdzjan: 'AZE', 'centralafrikanska republiken': 'CAF',
  'demokratiska republiken kongo': 'COD', egypten: 'EGY', elfenbenskusten: 'CIV', etiopien: 'ETH',
  filippinerna: 'PHL', georgien: 'GEO', indien: 'IND', irak: 'IRQ', jemen: 'YEM', jordanien: 'JOR',
  kambodja: 'KHM', kamerun: 'CMR', kuba: 'CUB', libanon: 'LBN', libyen: 'LBY', mauretanien: 'MRT',
  'moçambique': 'MOZ', moldavien: 'MDA', nordkorea: 'PRK', palestina: 'PSE', 'republiken kongo': 'COG',
  ryssland: 'RUS', saudiarabien: 'SAU', sydsudan: 'SSD', syrien: 'SYR', tchad: 'TCD', tunisien: 'TUN',
  turkiet: 'TUR', ukraina: 'UKR',
};
