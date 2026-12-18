/**
 * Display width of a SERP title or meta description. Search results truncate by pixels that
 * roughly follow the East Asian Width rule: a CJK ideograph, kana, hangul syllable or full-width
 * form takes about two Latin characters, so a Chinese title of 30 characters is as wide as a
 * 60-character English one. Width is what the length budgets (title <= 60, description <= 160)
 * are measured in; `.length` counts a Chinese character as 1 and lets zh copy run long.
 *
 * Pure and dependency-free: used by src/lib/seo.ts, src/i18n/country-title.ts, the layout and
 * scripts/validate-seo.ts.
 */
const WIDE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x1100, 0x115f], // Hangul Jamo
  [0x2e80, 0x303e], // CJK radicals, Kangxi, CJK symbols and punctuation
  [0x3041, 0x33ff], // Hiragana, Katakana, Bopomofo, CJK compatibility
  [0x3400, 0x4dbf], // CJK extension A
  [0x4e00, 0x9fff], // CJK unified ideographs
  [0xa000, 0xa4cf], // Yi
  [0xac00, 0xd7a3], // Hangul syllables
  [0xf900, 0xfaff], // CJK compatibility ideographs
  [0xfe30, 0xfe4f], // CJK compatibility forms
  [0xff00, 0xff60], // Full-width forms (！＂．（ etc.)
  [0xffe0, 0xffe6], // Full-width signs
  [0x20000, 0x3fffd], // CJK extensions B onward
];

/** SERP budgets in display width: <title> at most 60, meta description at most 160. */
export const TITLE_MAX_WIDTH = 60;
export const DESCRIPTION_MAX_WIDTH = 160;

/** Display width: each code point counts 1, or 2 when it is East Asian wide. */
export function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const wide = WIDE_RANGES.some(([from, to]) => code >= from && code <= to);
    width += wide ? 2 : 1;
  }
  return width;
}

/**
 * The first candidate (most complete first) whose display width fits `max`. When none fits, the
 * shortest is returned, so the caller can still be checked (validate-seo) rather than cut mid-word.
 */
export function fitWithin(candidates: readonly string[], max: number): string {
  const fitting = candidates.find((c) => textWidth(c) <= max);
  return fitting ?? candidates.reduce((shortest, c) => (textWidth(c) < textWidth(shortest) ? c : shortest));
}
