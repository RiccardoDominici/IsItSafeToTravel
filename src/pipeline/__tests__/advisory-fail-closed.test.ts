import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { classifyDkPage } from '../fetchers/advisories-tier2b.js';
import { normalizeNoLevel } from '../normalize/advisory-levels.js';

/**
 * "No evidence is not level 1" (incident 2026-12-12..18).
 *
 * um.dk answered 200 to every country slug with pages that were not its travel guides. The
 * Danish extractor found no tier box, returned its "defensive" level 1, and Denmark was
 * published as "normal precautions" for 247 countries. Norway's normalizer defaulted to 1 the
 * same way and published Ukraine as level 1. Both must return null (skip the country) unless
 * the page positively shows a level.
 */

const dkGuide = (items: string): string =>
  `<html><body><h1>Rejsevejledning</h1><ul class="accordion">${items}</ul></body></html>`;
const dkTier = (modifier: string, subtitle: string): string =>
  `<li class="accordion-item travel-guide-accordion__item travel-guide-accordion__item--${modifier}">` +
  `<span class="travel-guide-accordion__subtitle">${subtitle}</span></li>`;

const GARBAGE_PAGES: Record<string, string> = {
  'empty body': '<html><head><title>um.dk</title></head><body></body></html>',
  'bot challenge': '<html><body><h1>Just a moment...</h1><p>Checking your browser before accessing um.dk</p></body></html>',
  'generic landing page served for every slug':
    '<html><body><nav><a href="/rejse-og-ophold">Rejse og ophold</a></nav><main><h1>Udenrigsministeriet</h1>' +
    '<p>Velkommen til Udenrigsministeriets hjemmeside.</p></main></body></html>',
  'error page with status 200': '<html><body><h1>Siden blev ikke fundet</h1></body></html>',
  'not html at all': '{"error":"service unavailable"}',
  'empty string': '',
};

describe('Denmark: a page without a tier is not level 1', () => {
  for (const [name, html] of Object.entries(GARBAGE_PAGES)) {
    it(`garbage 200 page (${name}) -> null`, () => {
      assert.equal(classifyDkPage(html), null);
    });
  }

  it('"no guidance published" stub -> null, even if it carried a tier box', () => {
    const stub = '<html><body><p>Vi har ingen rejsevejledning for Burundi.</p></body></html>';
    assert.equal(classifyDkPage(stub), null);
    assert.equal(
      classifyDkPage(dkGuide(`<li>Vi har ingen rejsevejledning for Burundi</li>${dkTier('low', 'Hele landet')}`)),
      null,
    );
  });

  it('accordion items without a tier modifier -> null', () => {
    assert.equal(classifyDkPage(dkGuide('<li class="accordion-item"><span>Indrejse</span></li>')), null);
  });

  it('a real guide still resolves: whole-country tier wins, region-only reads as 2', () => {
    assert.equal(classifyDkPage(dkGuide(dkTier('high', 'Hele landet'))), 4);
    assert.equal(
      classifyDkPage(dkGuide(dkTier('low', 'Hele landet, undtagen grænseområdet') + dkTier('high', 'Grænseområdet'))),
      classifyDkPage(dkGuide(dkTier('low', 'Hele landet'))),
    );
    assert.equal(classifyDkPage(dkGuide(dkTier('high', 'Balochistan'))), 2);
    // Denmark's mildest tier maps to 2 (normalizeDkTier), so after the fix NO Danish page can
    // produce level 1: the only path to it was the removed "no tier" default.
    assert.equal(classifyDkPage(dkGuide(dkTier('minimal', 'Hele landet'))), 2);
  });
});

describe('Norway: no phrase, no level', () => {
  it('garbage or bare text -> null (was level 1)', () => {
    for (const text of ['', 'Ukraina', 'Just a moment... Checking your browser', 'Reiseinformasjon for Ukraina', 'Normal forsiktighet?']) {
      assert.equal(normalizeNoLevel(text), null, JSON.stringify(text));
    }
  });

  it('there is no level-1 path at all', () => {
    for (const text of ['Trygt å reise', 'Ingen reiseråd', 'Normal forsiktighet', 'vanlige forholdsregler']) {
      assert.notEqual(normalizeNoLevel(text), 1, text);
    }
  });

  it('phrases that advise against travel keep their level', () => {
    assert.equal(normalizeNoLevel('Utenriksdepartementet fraråder alle reiser til Ukraina'), 4);
    assert.equal(normalizeNoLevel('UD fraråder reiser som ikke er strengt nødvendige'), 3);
    assert.equal(normalizeNoLevel('Reisende bør utvise forsiktighet'), 2);
  });
});
