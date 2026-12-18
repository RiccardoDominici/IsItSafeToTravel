/**
 * Coverage-surge check: the upper side of the per-source floor (source-floor.ts).
 *
 * The floor only asked "are there enough rows?". On 2026-12-12 um.dk answered 200 to every
 * slug with a page that was not a travel guide, the parser read each one as level 1, and
 * Denmark went from 31 countries to 247. More rows than ever looked like the best day on
 * record, so it became the high-water mark and was restored for the following six days.
 *
 * A jump alone is not proof of a fault: parser repairs and recoveries raise coverage too
 * (ch 15 -> 176, nz 28 -> 220, fr 10 -> 184, cz 53 -> 198 after a partial outage). So two
 * signals must agree, both measured on the archive (every issuer, every day since
 * 2026-03-27, genuine rows only):
 *
 *   1. JUMP: today's rows exceed SURGE_RATIO x the issuer's best genuine day of the last
 *      SURGE_WINDOW_DAYS, plus SURGE_SLACK. The baseline is the window MAXIMUM, so coming
 *      back from a partial outage is not a jump at all (cz 2026-11-03: 198 against a
 *      window maximum of 198).
 *   2. LEVEL-1 SHARE: at least SURGE_LEVEL1_SHARE of today's rows are level 1, the value a
 *      fail-open parser writes when it finds no evidence. Among the jumps in the archive
 *      the legitimate ones have a level-1 share of 0.58 at most (0.86 for Estonia's first
 *      day); every jump at 0.95 or more was fabricated, all at exactly 1.00: be 174, ie 188,
 *      it 50, pl 95, pt 65 (the pre-revision "defaults to level 1" parsers) and dk 247 on
 *      2026-12-12. Replayed over all 5,280 issuer-days of the archive, the rule fires on
 *      those six issuers' days and nothing else; since 2026-10-17 only on dk 2026-12-12.
 *
 * SURGE_MIN_ROWS keeps the tiny issuers (ar 2, br 1-3, no 1) out: two rows cannot show a
 * distribution. (It also lets the old fabricated hk 13 and ch 15 days through; an issuer that
 * small is the quarantine's job.) An issuer with no rows in the window has baseline 0, so its first day is
 * checked as well: 20 or more countries of which 95% are "normal precautions" is not what
 * any government in the archive has ever published.
 *
 * The caller discards a surging issuer's rows for the day and lets the ordinary floor
 * violation path restore its most recent healthy day. The surge day is cached without the
 * rows, so it can never size a floor or be restored. For the same reason the verdict is
 * sticky: the baseline does not rise while the surge lasts, so a source that really did
 * start publishing 95% level 1 would be discarded every day until someone looks (each day
 * is reported in the run and in the notification).
 */
export const SURGE_WINDOW_DAYS = 14;
export const SURGE_RATIO = 1.5;
export const SURGE_SLACK = 10;
export const SURGE_LEVEL1_SHARE = 0.95;
export const SURGE_MIN_ROWS = 20;

export interface SurgeVerdict {
  surge: boolean;
  count: number;
  baseline: number;
  level1Share: number;
}

/**
 * @param levels   today's levels of one issuer, one per country
 * @param baseline the issuer's highest genuine count in the trailing window (0 = none)
 */
export function detectSurge(levels: number[], baseline: number): SurgeVerdict {
  const count = levels.length;
  const level1Share = count === 0 ? 0 : levels.filter((l) => l <= 1).length / count;
  const surge =
    count >= SURGE_MIN_ROWS &&
    count > SURGE_RATIO * baseline + SURGE_SLACK &&
    level1Share >= SURGE_LEVEL1_SHARE;
  return { surge, count, baseline, level1Share };
}

export interface SurgeDrop {
  issuer: string;
  infoFile: string;
  runDate: string;
  count: number;
  baseline: number;
  level1Share: number;
}

// The tiers run inside fetchAllSources and return only a FetchResult; run.ts collects the
// day's surge drops from here to put them in the quarantine report (and so in the run
// summary and the notification).
const drops: SurgeDrop[] = [];

export function recordSurgeDrop(drop: SurgeDrop): void {
  drops.push(drop);
}

/** Returns the surge drops recorded so far in this process and clears the list. */
export function drainSurgeDrops(): SurgeDrop[] {
  return drops.splice(0, drops.length);
}
