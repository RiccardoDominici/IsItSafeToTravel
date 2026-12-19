import * as cheerio from 'cheerio';
import type { UnifiedLevel } from '../normalize/advisory-levels.js';

/**
 * Ireland (ireland.ie, Department of Foreign Affairs): security rating of one country
 * fiche, or null when the response is not positively that country's fiche.
 *
 * Until 2026-12-18 the level was `normalizeIeRating` over the first `.accordion__title` of
 * whatever answered 200, defaulting to 1: any page of the site with an accordion (a passport
 * FAQ, a consular page served for every slug) read as "normal precautions".
 *
 * A fiche is recognised by all of:
 *   - `body.template-travel-country-page` (the index is `template-travel-index-page`, other
 *     pages `template-free-form-page`);
 *   - `link[rel=canonical]` equal to the URL that was requested;
 *   - the "Security Status" heading block (`.security-status-heading`) followed, in the same
 *     wrapper, by the rating accordion (`.accordion_travel`), whose title is the rating.
 * The rating must be one of the four the DFA publishes, level 1 included: on 2026-12-18 the
 * 207 live fiches read "Normal Precautions" 89, "High Degree of Caution" 79, "Avoid
 * Non-Essential Travel" 16, "Do Not Travel" 23, and nothing else. Any other title is a scale
 * this parser does not know: null.
 */
export const IE_RATINGS: Readonly<Record<string, UnifiedLevel>> = {
  'normal precautions': 1,
  'high degree of caution': 2,
  'avoid non-essential travel': 3,
  'do not travel': 4,
};

export function classifyIePage(html: string, expectedUrl: string): UnifiedLevel | null {
  const $ = cheerio.load(html);
  if (!$('body').hasClass('template-travel-country-page')) return null;
  if ($('link[rel="canonical"]').attr('href') !== expectedUrl) return null;
  const heading = $('.security-status-heading');
  if (heading.length !== 1) return null;
  const titles = heading.parent().find('.accordion_travel .accordion__title');
  if (titles.length !== 1) return null;
  const rating = titles.text().replace(/\s+/g, ' ').trim().toLowerCase();
  return IE_RATINGS[rating] ?? null;
}
