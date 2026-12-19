import * as cheerio from 'cheerio';

/**
 * Portugal (portaldascomunidades.mne.gov.pt): what one country's "Conselhos aos Viajantes"
 * page says, or null when the response is not positively that country's page.
 *
 * Until 2026-12-18 any 200 response with 20 characters in `.com-content-article__body` and
 * no "Avisos" heading was level 1. Palestine's one-line stub ("Ver Israel e Territórios
 * Palestinianos Ocupados") was published as "normal precautions" that way, and so would any
 * other article of the portal.
 *
 * A country page is recognised by all of:
 *   - `meta[property="og:url"]` equal to the URL that was requested (the site has no
 *     canonical link; another country's page or the portal's homepage is not this page);
 *   - the article body `.com-content-article__body`;
 *   - the ministry's disclaimer heading "Nota importante", which opens every country page.
 * Then either the page has an "Avisos" section (returned as text for normalizePtLevel), or
 * it has none AND carries the standard "APP REGISTO VIAJANTE" block that follows the
 * warnings slot on the ordinary layout: that is the ministry's page with nothing flagged,
 * the only road to level 1. A page with neither (South Africa and Luxembourg used a
 * different layout on 2026-12-18, with advice in prose this parser does not read) is null.
 */
export type PtPageVerdict =
  | { kind: 'calm'; bodyText: string }
  | { kind: 'avisos'; avisosText: string; bodyText: string };

const PT_AVISOS_START = /^avisos?\b/i;
const PT_SECTION_END = /^(app registo viajante|informa[cç][aã]o geral|contactos)/i;
const PT_DISCLAIMER = /nota importante/i;
const PT_APP_BLOCK = /app registo viajante/i;

/**
 * The "Avisos" (warnings) section only, not the whole body: the encyclopedic "Informação
 * geral" section reuses the "desaconselh*" vocabulary for unrelated topics (Mexico's page
 * calls psychotropic substances "fortemente desaconselhada"). "" when there is no section.
 */
export function extractPtAvisosText($: cheerio.CheerioAPI): string {
  const body = $('.com-content-article__body');
  const parts: string[] = [];
  let collecting = false;
  for (const el of body.children().toArray()) {
    const text = $(el).text().trim();
    if (!text) continue;
    if (!collecting) {
      if (PT_AVISOS_START.test(text)) collecting = true;
      continue;
    }
    if (PT_SECTION_END.test(text)) break;
    parts.push(text);
  }
  if (parts.length > 0) return parts.join(' ').replace(/\s+/g, ' ').trim();

  // Pages where the disclaimer and the Avisos heading share one DOM node (Russia): the same
  // idea on the flattened text. The lookbehind keeps "pré-aviso" (advance notice of a
  // strike) from being read as the heading.
  const fullText = body.text().replace(/\s+/g, ' ').trim();
  const m = fullText.match(/(?<!-)\bavisos?\b/i);
  if (!m || m.index === undefined) return '';
  const rest = fullText.slice(m.index + m[0].length);
  const endMatch = rest.match(/app registo viajante|informa[cç][aã]o geral/i);
  return (endMatch && endMatch.index !== undefined ? rest.slice(0, endMatch.index) : rest).trim();
}

export function classifyPtPage(html: string, expectedUrl: string): PtPageVerdict | null {
  const $ = cheerio.load(html);
  if ($('meta[property="og:url"]').attr('content') !== expectedUrl) return null;
  const body = $('.com-content-article__body');
  if (body.length !== 1) return null;
  const bodyText = body.text().replace(/\s+/g, ' ').trim();
  if (!PT_DISCLAIMER.test(bodyText)) return null;

  const avisosText = extractPtAvisosText($);
  if (avisosText) return { kind: 'avisos', avisosText, bodyText };
  if (PT_APP_BLOCK.test(bodyText)) return { kind: 'calm', bodyText };
  return null;
}
