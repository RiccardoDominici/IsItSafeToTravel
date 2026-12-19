/**
 * Copy of the news page, the regions hub, the region pages, the global-safety page and the compare
 * guide: same shape and same placeholders in the 7 languages, snippets inside the SERP budgets
 * once the numbers are filled in, and each language's own conventions.
 */
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { Lang } from '../ui';
import { newsPageCopy } from '../news-page-copy';
import { regionPagesCopy } from '../region-pages-copy';
import { globalSafetyCopy } from '../global-safety-copy';
import { compareCopy, EXAMPLE_PAIRS } from '../compare-copy';
import { statsLabels, fill, plural } from '../stats-labels-copy';
import { textWidth, TITLE_MAX_WIDTH, DESCRIPTION_MAX_WIDTH } from '../../lib/text-width';
import { REGIONS } from '../../lib/region-stats';

const LANGS: Lang[] = ['en', 'it', 'es', 'fr', 'pt', 'zh', 'de'];
const MODULES = { newsPageCopy, regionPagesCopy, globalSafetyCopy, compareCopy, statsLabels } as Record<string, Record<Lang, unknown>>;

/** Every string of a copy object with its dotted path. */
function strings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('statistics pages copy', () => {
  it('has the same keys and the same placeholders in every language', () => {
    for (const [name, mod] of Object.entries(MODULES)) {
      const reference = new Map(strings(mod.en));
      for (const lang of LANGS) {
        const own = new Map(strings(mod[lang]));
        assert.deepEqual([...own.keys()].sort(), [...reference.keys()].sort(), `${name}.${lang} keys`);
        for (const [path, text] of own) {
          assert.ok(text.trim().length > 0, `${name}.${lang}.${path} is empty`);
          // zh says "1 个" in its singular forms and needs no {n}; otherwise the sets must match.
          const expected = placeholders(reference.get(path)!);
          const got = placeholders(text);
          if (lang === 'zh' && /\.(0)$/.test(path)) assert.ok(got.every((p) => expected.includes(p)), `${name}.zh.${path}`);
          else assert.deepEqual(got, expected, `${name}.${lang}.${path} placeholders`);
        }
      }
    }
  });

  it('keeps titles and descriptions inside the SERP width with three-digit counts', () => {
    const counts = { scored: 248, places: 248, partial: 248 };
    for (const lang of LANGS) {
      const hub = regionPagesCopy[lang].hub;
      assert.ok(textWidth(hub.title) <= TITLE_MAX_WIDTH, `${lang} hub title ${textWidth(hub.title)}`);
      const descriptions = [fill(hub.description, counts), fill(globalSafetyCopy[lang].description, counts)];
      for (const region of REGIONS) {
        descriptions.push(fill(regionPagesCopy[lang].page.description, { ...counts, regionIn: statsLabels[lang].regionIn[region] }));
      }
      for (const d of descriptions) {
        assert.doesNotMatch(d, /\{\w+\}/, `${lang}: unfilled placeholder in "${d}"`);
        assert.ok(textWidth(d) <= DESCRIPTION_MAX_WIDTH, `${lang} description is ${textWidth(d)} wide: ${d}`);
        assert.ok(textWidth(d) >= 100, `${lang} description is only ${textWidth(d)} wide: ${d}`);
      }
    }
  });

  it('never states a figure of its own', () => {
    // Counts and scores are placeholders; the only digits allowed are fixed scale and rule numbers.
    const allowed = /\b(0|1|5|6|7|8|10|2026)\b/g;
    for (const [name, mod] of Object.entries(MODULES)) {
      for (const lang of LANGS) {
        for (const [path, text] of strings(mod[lang])) {
          const rest = text.replace(/\{\w+\}/g, '').replace(allowed, '');
          assert.doesNotMatch(rest, /\d/, `${name}.${lang}.${path}: ${text}`);
        }
      }
    }
  });

  it('German addresses the reader as "Sie"', () => {
    const du = /\b(du|dich|dir|dein|deine|deinen|deinem|deiner|deines|kannst|möchtest|wähle|klicke|suche)\b/i;
    for (const [name, mod] of Object.entries(MODULES)) {
      for (const [path, text] of strings(mod.de)) assert.doesNotMatch(text, du, `${name}.de.${path}: ${text}`);
    }
  });

  it('Chinese uses full-width punctuation', () => {
    const cjk = '[\\u4e00-\\u9fff]';
    const asciiNextToCjk = new RegExp(`${cjk}[,;:?!()"']|[,;:?!()"']${cjk}|${cjk}\\.(\\s|$)`);
    for (const [name, mod] of Object.entries(MODULES)) {
      for (const [path, text] of strings(mod.zh)) {
        if (path === 'hub.title') continue; // "(2026)" follows the other zh titles of the site
        assert.doesNotMatch(text, asciiNextToCjk, `${name}.zh.${path}: ${text}`);
      }
    }
  });

  it('French puts a no-break space before a colon or semicolon and inside guillemets', () => {
    for (const [name, mod] of Object.entries(MODULES)) {
      for (const [path, text] of strings(mod.fr)) assert.doesNotMatch(text, / [:;»]|« /, `${name}.fr.${path}: ${text}`);
    }
  });

  it('fill leaves an unknown placeholder visible and plural picks by count', () => {
    assert.equal(fill('{a} of {b}', { a: 3 }), '3 of {b}');
    assert.equal(plural(['one', 'many'], 1), 'one');
    assert.equal(plural(['one', 'many'], 0), 'many');
    assert.equal(plural(['one', 'many'], 7), 'many');
  });

  it('example pairs are distinct ISO3 pairs', () => {
    for (const [a, b] of EXAMPLE_PAIRS) {
      assert.match(a, /^[A-Z]{3}$/);
      assert.match(b, /^[A-Z]{3}$/);
      assert.notEqual(a, b);
    }
  });
});
