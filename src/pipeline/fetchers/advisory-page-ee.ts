import * as cheerio from 'cheerio';
import type { UnifiedLevel } from '../normalize/advisory-levels.js';

/**
 * Estonia (reisitargalt.vm.ee): level of one destination page, or null when the response is
 * not positively that destination's page.
 *
 * Until 2026-12-18 the level came from keyword search over the RAW HTML of whatever answered
 * 200, defaulting to 1. Two faults followed. Any 200 page without a keyword was "normal
 * precautions" (the um.dk failure mode), and words anywhere in the page set the level: "tuleb
 * Teil riigist lahkuda" in the visa section made the United States level 4, the stock
 * sentence about leaving demonstrations did the same for Singapore and Kazakhstan.
 *
 * A destination page is recognised by three things together:
 *   - `body.single-destination` (the WordPress template of a destination; the homepage is
 *     `home page`, the error page has no body class);
 *   - `link[rel=canonical]` equal to the URL that was requested (another country's page, or a
 *     redirect to the homepage, is not this country's page);
 *   - both `.destination-content__alerts` (the warning box, present and EMPTY on calm
 *     destinations) and `.destination-content__content` (the country text).
 * The ministry states its advice in the warning box, in the country text, or in both (the
 * Central African Republic and Mauritania have an empty box and the advice in the text), so
 * both are read, sentence by sentence. Only a sentence that advises against TRAVEL counts;
 * level 1 is a recognised page on which no sentence does.
 *
 * Estonia has no numbered scale. The mapping follows its own wording:
 *   4  "mitte reisida" / "täielikult vältida" / "riigist lahkuda" about the country
 *   3  the same softened by "(ilma tungiva / vältimatu) vajaduseta" or "võimalusel", and a
 *      plain "reisimist vältida" / "reisisihtkohana vältida"
 *   2  any of the above about a named part of the country (the regional doctrine of the
 *      other parsers), or a warning box that asks for heightened attention
 * A warning box whose text has none of the known words, and is not the border-control
 * notice, is something this parser cannot read: null, never 1.
 */

const EE_BASE = 'https://reisitargalt.vm.ee';

/** The destination URL for a slug, exactly as the site's canonical link writes it. */
export function eeDestinationUrl(slug: string): string {
  return `${EE_BASE}/sihtkoht/${slug}/`;
}

/** A named part of the country: border areas, a region, a province, an island, a compass half. */
const EE_REGIONAL =
  /piirneva|piiriala|piiriäär|piiri äär|piirile|piiriga|piirkon|provints|osariik|osariiki|saarele|saarestik|idaos|lääneos|lõunaos|põhjaos|kirdeos|kaguos|prefektuur|aladele|maapiirkon|läänekalda|kõrbe|militaartsoon|rajoon/;
/** Advice addressed to a subgroup (travellers with health problems, women alone), not to everyone. */
const EE_SUBGROUP = /reisijatel|naistel/;
const EE_SOFTENED = /vajaduseta|võimalusel/;
const EE_CAUTION = /(?:väga|eriti|hästi)\s+(?:tähelepanelik|ettevaatlik)/;
const EE_ANY_WARNING_WORD = /vältida|hoiduda|mitte reisida|tähelepanelik|ettevaatlik|lahkuda/;
/** Schengen internal border-control notices (Germany, France, Poland, the Netherlands): information, no advice. */
const EE_INFORMATIONAL = /piirikontroll/;

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim().toLowerCase())
    .filter(Boolean);
}

/** Level of one sentence, 0 when it is not advice against travel. */
export function eeSentenceLevel(sentence: string): 0 | 2 | 3 | 4 {
  const s = sentence.toLowerCase();
  if (EE_SUBGROUP.test(s)) return 0;
  const noTravel = /mitte reisida/.test(s);
  const avoidTravel = /vältida/.test(s) && /reisimist|reisimine|reisisihtkoh/.test(s);
  const leave = /soovitame[^.]*riigist lahkuda/.test(s);
  const avoidEntering = /vältida[^.]*sisenemist/.test(s);
  if (avoidEntering && !noTravel && !avoidTravel) return 2;
  if (!noTravel && !avoidTravel && !leave) return 0;
  if (EE_REGIONAL.test(s)) return 2;
  if (leave) return 4;
  if (EE_SOFTENED.test(s)) return 3;
  if (noTravel || /täielikult/.test(s)) return 4;
  return 3;
}

function blockText(html: string): string {
  const withBreaks = html.replace(/<\/(?:p|li|h[1-6]|div|td|th)>|<br\s*\/?>/gi, '. ');
  return cheerio.load(`<div>${withBreaks}</div>`)('div').first().text();
}

/**
 * @param html        the response body
 * @param expectedUrl the destination URL that was requested (eeDestinationUrl)
 */
export function classifyEePage(html: string, expectedUrl: string): UnifiedLevel | null {
  const $ = cheerio.load(html);
  if (!$('body').hasClass('single-destination')) return null;
  if ($('link[rel="canonical"]').attr('href') !== expectedUrl) return null;
  const alertBox = $('.destination-content__alerts');
  const content = $('.destination-content__content');
  if (alertBox.length !== 1 || content.length !== 1) return null;
  content.find('script,style').remove();

  let level = 0;

  const alerts = alertBox
    .find('.alerts__item')
    .map((_, el) => $(el).find('.alerts__text').text().replace(/\s+/g, ' ').trim())
    .get();
  for (const alert of alerts) {
    const lower = alert.toLowerCase();
    if (!lower) return null; // an alert with no text: not the markup this parser knows
    let alertLevel = 0;
    for (const s of sentences(alert)) alertLevel = Math.max(alertLevel, eeSentenceLevel(s));
    if (alertLevel === 0) {
      if (EE_CAUTION.test(lower) || EE_ANY_WARNING_WORD.test(lower)) alertLevel = 2;
      else if (!EE_INFORMATIONAL.test(lower)) return null; // unread warning: never guess
    }
    level = Math.max(level, alertLevel);
  }

  for (const s of sentences(blockText(content.html() ?? ''))) {
    level = Math.max(level, eeSentenceLevel(s));
  }

  return (level === 0 ? 1 : level) as UnifiedLevel;
}
