import { readJson } from '../utils/fs.js';
import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import type { RawIndicator, AdvisoryInfo } from '../types.js';
import type { AdvisoryInfoMap } from './advisories.js';
import { DATA_REVISION_SINCE } from '../config/data-revision.js';
import { ADVISORY_INVALIDATIONS, isInvalidatedEntry, type AdvisoryInvalidation } from './advisory-invalidations.js';
import { detectSurge, recordSurgeDrop, SURGE_WINDOW_DAYS } from './source-surge.js';
import { UNAVAILABLE_ISSUERS, unavailableIssuer, type UnavailableIssuer } from '../config/unavailable-issuers.js';

/**
 * Per-source floor enforcement for multi-issuer advisory tiers.
 *
 * Guards every issuer of a tier against silent coverage collapse — including
 * the hardest case, an issuer dropping to ZERO rows (its parser breaking with
 * the site's HTML redesign), which is invisible to any check that only looks
 * at what was fetched. The US source failed exactly like that, unnoticed,
 * between 2026-05-27 and 2026-06-02; later post-mortems found it, pt/be/ie/
 * it/pl and sk had died the same way by August 2026.
 *
 * Eight mechanisms:
 *   1. EXPECTED ISSUERS — the caller passes the tier's full issuer list from
 *      code, so a zero-row issuer is checked too (count treated as 0).
 *   2. HIGH-WATER BASELINE — each issuer's floor adapts to its historical
 *      maximum coverage across ALL cached info files (not just the most
 *      recent one, which would ratchet down during slow decay). Only rows the
 *      issuer FETCHED that day count: until 2026-12-18 restored rows counted
 *      too, so one bad day (dk, 247 rows on 2026-12-12) raised the floor to
 *      149, the 31 real rows became a "violation", the bad day was restored,
 *      and each restored day again showed 247 rows. Restored rows now size
 *      nothing, and known-bad issuer-days are skipped (mechanism 6). Since
 *      2026-12-18 only days on or after the data revision (mechanism 5) size
 *      it too: a pre-revision count is the output of parsers that revision
 *      fixed, and "183 rows" from a parser that defaulted to level 1 (rs,
 *      2026-03-27) kept the floor at 110 while the repaired parser's honest
 *      104 rows were reported as a violation every day, with nothing to
 *      restore. The rule that already barred those days as a restore SOURCE
 *      now bars them as a YARDSTICK as well.
 *   3. PER-ISSUER FLOORS — small issuers legitimately cover few countries;
 *      callers pass measured minimums so they don't trigger daily false
 *      positives that would mask real regressions.
 *   4. BOUNDED, RECENCY-AWARE RESTORE — on violation we restore from the
 *      MOST RECENT cached file in which the issuer was healthy (not
 *      whichever file happened to hold the all-time max — that could be
 *      months stale and republish a since-changed advisory level), and only
 *      if that file is at most MAX_RESTORE_AGE_DAYS old. An issuer dead
 *      longer than that gets NO restore and a loud, unmissable error instead
 *      — showing nothing is safer than quietly serving a months-old level
 *      forever (this is exactly how 9 dead issuers kept republishing their
 *      pre-August historical-maximum data through 2026-09-25, some of it
 *      flatly wrong, e.g. Italy/Ireland showing "normal precautions" for
 *      Afghanistan from a 2026-03-27 cache).
 *   5. DATA-REVISION FLOOR — on top of the 14-day bound, a cache dated before
 *      DATA_REVISION_SINCE (config/data-revision.ts) is NEVER used as a
 *      restore source, however healthy-by-count and however recent. Every
 *      pre-revision cache was produced by parsers this revision fixed, so a
 *      "healthy" pre-revision day (e.g. hk/dk/ch/rs's own pre-fix output)
 *      just means the bug was productive, not that the data is trustworthy
 *      — without this, the 14-day bound alone would still let a currently-
 *      broken issuer's last pre-fix day (always the most recent, so always
 *      "healthy" and "recent") keep getting restored for up to 14 MORE days
 *      after the fix ships.
 *   6. INVALIDATED ISSUER-DAYS — advisory-invalidations.ts names the days on
 *      which one issuer's rows are known to be wrong. They are ignored by
 *      the high-water mark, the healthy-day scan, the rows a restore copies
 *      and the surge baseline, for that issuer only.
 *   7. COVERAGE SURGE — the floor used to be one-sided: too few rows was a
 *      fault, any number above it was health. An issuer whose coverage jumps
 *      far above its recent best AND is almost entirely level 1 (source-
 *      surge.ts, thresholds measured on the archive) has its rows discarded
 *      for the day, then goes through the ordinary violation path below.
 *   8. KNOWN-UNAVAILABLE ISSUERS — config/unavailable-issuers.ts names the
 *      issuers whose sites refuse automated requests. At zero rows they are
 *      reported once per tier as known, not as a daily "parser needs repair"
 *      error, and are not restored. With rows they take every check above
 *      and the run says the listing is out of date. Unlisted issuers are
 *      untouched, so a new failure is as loud as before.
 */

/** Default absolute floor for issuers without an explicit override. */
const DEFAULT_ABSOLUTE_FLOOR = 25;
/** Relative floor fraction of the issuer's historical high-water mark. */
const RELATIVE_FLOOR_RATIO = 0.6;

/**
 * Restores are only trusted up to this many days old. Beyond that we stop
 * restoring and error loudly instead — a country's real advisory level can
 * change substantially in two weeks, so quietly republishing an older and
 * older snapshot forever would drift from reality with no signal that
 * anything is wrong. 14 days rides out a transient site hiccup, a missed
 * run, or a slow parser fix without silently going stale.
 */
export const MAX_RESTORE_AGE_DAYS = 14;

type TierAdvisoryEntry = AdvisoryInfo & { level?: number };
/** AdvisoryInfoMap has fixed issuer keys; generic per-issuer iteration needs a loosened view. */
type LooseInfoMap = Record<string, Record<string, TierAdvisoryEntry | undefined> | undefined>;
const loose = (m: AdvisoryInfoMap): LooseInfoMap => m as unknown as LooseInfoMap;

interface EnforceOpts {
  logPrefix: string;                // e.g. '[ADVISORIES-T1]'
  infoFile: string;                 // e.g. 'advisories-tier1-info.json'
  /** Full issuer list for this tier (from code) — catches zero-row collapses. */
  expectedIssuers: string[];
  /** Measured absolute minimums per issuer (small issuers need lower floors). */
  floors?: Record<string, number>;
  indicators: RawIndicator[];       // mutated in place (restores appended)
  advisoryInfo: AdvisoryInfoMap;    // mutated in place (missing keys filled)
  errors: string[];                 // appended with human-readable reports
  /**
   * The pipeline's run date (YYYY-MM-DD) — NEVER Date.now(). The pipeline can
   * be re-run for a past date (`run.ts 2026-08-01`); "how old is this cache"
   * must be measured against the date being processed, not wall-clock time,
   * or a backfill run would treat every cache as ancient (or as brand new).
   */
  runDate: string;
  /**
   * Root of the per-day raw-data cache, one subdirectory per YYYY-MM-DD.
   * Defaults to `data/raw` under CWD; overridable so tests can point at a
   * throwaway fixture directory instead of the real multi-year archive.
   */
  rawBaseDir?: string;
  /**
   * Caches dated before this are never used as a restore source (see
   * DATA_REVISION_SINCE in config/data-revision.ts for why). Defaults to
   * that constant; overridable so tests can exercise the 14-day bound in
   * isolation with fixture dates that predate the real cutoff.
   */
  revisionSince?: string;
  /** Known-bad issuer-days; defaults to ADVISORY_INVALIDATIONS. Overridable for tests. */
  invalidations?: readonly AdvisoryInvalidation[];
  /** Known-unavailable issuers; defaults to UNAVAILABLE_ISSUERS. Overridable for tests. */
  unavailable?: readonly UnavailableIssuer[];
}

/** Group indicator counts by issuer key parsed from the `advisories_<key>` source tag. */
function countByIssuer(indicators: RawIndicator[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ind of indicators) {
    const m = /^advisories_([a-z]{2})$/.exec(ind.source);
    if (!m) continue;
    counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return counts;
}

interface HighWater {
  count: number;
  path: string | null;
}

interface ArchiveStats {
  /**
   * Max GENUINE coverage per issuer since the data revision (restored rows,
   * invalidated issuer-days and pre-revision days excluded), used ONLY to
   * size the relative floor.
   */
  highWater: Map<string, HighWater>;
  /**
   * Per-date, per-issuer GENUINE-only counts (restored entries excluded) —
   * used to find the most recent healthy day. Restored entries are excluded
   * so a restore can never "look" healthy to tomorrow's scan and re-restore
   * itself forever: without this, day N restores from day N-1, day N+1 then
   * sees day N as healthy (it has a full count!) and restores from IT
   * instead, and the chain never terminates — verified live 2026-09-25,
   * see source-floor.test.ts 'a restored day never counts as healthy'.
   * Pre-fix archive days never carry restoredFrom (the field didn't exist),
   * so they still count as healthy at face value — a one-time, bounded
   * grace period of at most MAX_RESTORE_AGE_DAYS from whichever day this
   * fix first runs, not a permanent loophole.
   */
  genuineDaily: Map<string, Map<string, number>>; // dateDir -> (issuerKey -> count)
}

// One full archive scan per (rawBaseDir, infoFile) per process — the five
// tiers share run.ts's lifetime, so this memo keeps the daily pipeline cost
// to ~N_raw_dirs reads total. Keyed by rawBaseDir too so tests that inject a
// fixture dir never share a memo with the real archive (or with each other).
const archiveStatsCache = new Map<string, ArchiveStats>();

function listDateDirs(rawBaseDir: string): string[] {
  if (!existsSync(rawBaseDir)) return [];
  return readdirSync(rawBaseDir)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
}

/**
 * Scans every cached info file once, building both the high-water mark per
 * issuer since `revisionSince` (for floor sizing) and a per-date breakdown of
 * every day (for finding the most recent healthy day to restore from and the
 * "dead since" date). Scanning only the newest cache for the high-water mark
 * would let the baseline ratchet down during a gradual decay (200→150→110…);
 * the maximum over the whole revision makes sustained decay visible
 * immediately.
 */
function computeArchiveStats(
  infoFile: string,
  rawBaseDir: string,
  invalidations: readonly AdvisoryInvalidation[],
  revisionSince: string,
): ArchiveStats {
  const cacheKey = `${rawBaseDir}::${infoFile}::${revisionSince}::${JSON.stringify(invalidations)}`;
  const memo = archiveStatsCache.get(cacheKey);
  if (memo) return memo;

  const highWater = new Map<string, HighWater>();
  const genuineDaily = new Map<string, Map<string, number>>();

  for (const dateDir of listDateDirs(rawBaseDir)) {
    const p = join(rawBaseDir, dateDir, infoFile);
    if (!existsSync(p)) continue;
    const data = readJson<AdvisoryInfoMap>(p);
    if (!data) continue;
    const looseData = loose(data);

    // Genuine rows only: a row carrying restoredFrom was not fetched that day
    // (it would make a restore look like health to the next scan, and used to
    // ratchet the high-water mark up — see mechanism 2), and an invalidated
    // issuer-day is known to be wrong. The same count sizes the floor and
    // drives the healthy-day scan.
    const genuineCounts = new Map<string, number>();
    for (const entry of Object.values(looseData)) {
      if (!entry) continue;
      for (const k of Object.keys(entry)) {
        const info = entry[k];
        if (typeof info?.level !== 'number') continue;
        if (info.restoredFrom) continue;
        if (isInvalidatedEntry(k, dateDir, undefined, invalidations)) continue;
        genuineCounts.set(k, (genuineCounts.get(k) ?? 0) + 1);
      }
    }

    genuineDaily.set(dateDir, genuineCounts);
    // Pre-revision days stay in genuineDaily (the "dead since" message reads
    // them) but never size a floor: see mechanism 2.
    if (dateDir < revisionSince) continue;
    for (const [k, c] of genuineCounts) {
      const prev = highWater.get(k);
      if (!prev || c > prev.count) highWater.set(k, { count: c, path: p });
    }
  }

  const stats: ArchiveStats = { highWater, genuineDaily };
  archiveStatsCache.set(cacheKey, stats);
  return stats;
}

/** Whole-day difference between two YYYY-MM-DD dates (always >= 0). */
function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`);
  return Math.abs(Math.round(ms / 86_400_000));
}

interface HealthyDay {
  date: string;
  path: string;
}

/**
 * Most recent date (strictly before runDate) on which `key` met `floor` AND
 * is on/after revisionSince, and the LAST healthy date ever seen regardless
 * of revisionSince (even if too old, or pre-revision, to restore from) — the
 * latter drives the "dead since <date>" error message, which stays useful
 * diagnostic context even for a day this function won't restore from.
 */
function findMostRecentHealthyDay(
  stats: ArchiveStats,
  key: string,
  floor: number,
  runDate: string,
  rawBaseDir: string,
  infoFile: string,
  revisionSince: string,
): { mostRecent: HealthyDay | null; lastEverHealthy: string | null } {
  let mostRecent: HealthyDay | null = null;
  let lastEverHealthy: string | null = null;

  // Dates are YYYY-MM-DD strings, lexicographic order == chronological order.
  const dates = [...stats.genuineDaily.keys()].sort();
  for (const dateDir of dates) {
    if (dateDir >= runDate) continue; // never restore from today-or-later
    const count = stats.genuineDaily.get(dateDir)?.get(key) ?? 0;
    if (count < floor) continue;
    lastEverHealthy = dateDir; // dates are scanned ascending, so this keeps advancing
    // Pre-revision days can still be genuinely "healthy" by count and are
    // worth reporting above, but every one of them was produced by parsers
    // this revision fixed — never eligible as an actual restore SOURCE.
    if (dateDir < revisionSince) continue;
    mostRecent = { date: dateDir, path: join(rawBaseDir, dateDir, infoFile) };
  }

  return { mostRecent, lastEverHealthy };
}

/** The issuer's highest genuine count in the SURGE_WINDOW_DAYS before runDate (0 = none). */
function surgeBaseline(stats: ArchiveStats, key: string, runDate: string): number {
  let best = 0;
  for (const [dateDir, counts] of stats.genuineDaily) {
    if (dateDir >= runDate || daysBetween(runDate, dateDir) > SURGE_WINDOW_DAYS) continue;
    best = Math.max(best, counts.get(key) ?? 0);
  }
  return best;
}

/** Removes every row of one issuer from today's indicators and info map (both in place). */
function discardIssuer(key: string, indicators: RawIndicator[], advisoryInfo: AdvisoryInfoMap): void {
  for (let i = indicators.length - 1; i >= 0; i--) {
    if (indicators[i].source === `advisories_${key}`) indicators.splice(i, 1);
  }
  const target = loose(advisoryInfo);
  for (const iso3 of Object.keys(target)) {
    const entry = target[iso3];
    if (!entry || !(key in entry)) continue;
    delete entry[key];
    if (Object.keys(entry).length === 0) delete target[iso3];
  }
}

export function enforcePerSourceFloors(opts: EnforceOpts): void {
  const {
    logPrefix,
    infoFile,
    expectedIssuers,
    floors,
    indicators,
    advisoryInfo,
    errors,
    runDate,
    rawBaseDir = join(process.cwd(), 'data', 'raw'),
    revisionSince = DATA_REVISION_SINCE,
    invalidations = ADVISORY_INVALIDATIONS,
    unavailable = UNAVAILABLE_ISSUERS,
  } = opts;
  const knownUnavailable: string[] = [];
  const fetchedCounts = countByIssuer(indicators);

  // Union: every expected issuer is checked even when it produced zero rows.
  const keys = new Set([...expectedIssuers, ...fetchedCounts.keys()]);
  const stats = computeArchiveStats(infoFile, rawBaseDir, invalidations, revisionSince);

  for (const key of keys) {
    let count = fetchedCounts.get(key) ?? 0;

    // Mechanism 7: more rows than the issuer has recently had, nearly all of
    // them level 1, is a fail-open parser on a page that is not the advisory.
    // Discard the day's rows; count 0 then takes the violation path below.
    const levels = indicators.filter((i) => i.source === `advisories_${key}`).map((i) => i.value);
    const verdict = detectSurge(levels, surgeBaseline(stats, key, runDate));
    if (verdict.surge) {
      const surgeMsg =
        `${key.toUpperCase()}: COVERAGE SURGE discarded (${verdict.count} countries against a ` +
        `${SURGE_WINDOW_DAYS}-day best of ${verdict.baseline}, ${Math.round(verdict.level1Share * 100)}% level 1); ` +
        'the source is not serving its advisory pages or the parser is defaulting';
      console.error(`${logPrefix} ${surgeMsg}`);
      errors.push(surgeMsg);
      recordSurgeDrop({
        issuer: key, infoFile, runDate,
        count: verdict.count, baseline: verdict.baseline, level1Share: verdict.level1Share,
      });
      discardIssuer(key, indicators, advisoryInfo);
      count = 0;
    }

    // Mechanism 8. Checked AFTER the surge discard: a listed issuer that comes
    // back as a level-1 flood is discarded above and counts as still absent.
    const listed = unavailableIssuer(key, unavailable);
    // A listed issuer whose rows were just discarded as a surge has already been
    // reported, loudly; it gets no restore and no "known unavailable" line today.
    if (listed && verdict.surge) continue;
    if (listed && count === 0) {
      // The sub-fetcher's own failure line ("SK: The operation was aborted due to
      // timeout") is the same known fact: fold it into the one line, out of the errors.
      const own: string[] = [];
      for (let i = errors.length - 1; i >= 0; i--) {
        if (errors[i].startsWith(`${key.toUpperCase()}: `)) own.unshift(...errors.splice(i, 1));
      }
      const today = own.length > 0 ? `; today: ${own.map((e) => e.slice(key.length + 2)).join(' / ')}` : '';
      knownUnavailable.push(`${key.toUpperCase()} (since ${listed.since}: ${listed.reason}${today})`);
      continue;
    }
    if (listed) {
      const backMsg =
        `${key.toUpperCase()}: listed as unavailable but returned ${count} countries; ` +
        'check the levels, then remove it from config/unavailable-issuers.ts';
      console.warn(`${logPrefix} ${backMsg}`);
      errors.push(backMsg);
    }

    const hw = stats.highWater.get(key);
    const absoluteFloor = floors?.[key] ?? DEFAULT_ABSOLUTE_FLOOR;
    const floor = Math.max(absoluteFloor, Math.ceil(RELATIVE_FLOOR_RATIO * (hw?.count ?? 0)));
    if (count >= floor) continue;

    const kind = count === 0 ? 'COLLAPSED TO ZERO' : 'below floor';
    const msg =
      `${key.toUpperCase()}: ${kind} (${count} countries, floor ${floor}` +
      `${hw ? `, historical max ${hw.count}` : ', no cached history'})`;
    console.error(`${logPrefix} PER-SOURCE FLOOR VIOLATION — ${msg}; checking for a recent healthy cache`);
    errors.push(msg);

    const { mostRecent, lastEverHealthy } = findMostRecentHealthyDay(
      stats, key, floor, runDate, rawBaseDir, infoFile, revisionSince,
    );

    const age = mostRecent ? daysBetween(runDate, mostRecent.date) : null;
    if (!mostRecent || age === null || age > MAX_RESTORE_AGE_DAYS) {
      const deadSince = lastEverHealthy ?? 'never';
      // Distinguish WHY nothing was eligible: a recent-but-pre-revision day
      // (excluded outright, regardless of age) reads very differently from
      // "genuinely aged out" — reporting the latter's wording for the former
      // would say e.g. "older than 14 days" about a cache from yesterday.
      let reason: string;
      if (!mostRecent && lastEverHealthy !== null && lastEverHealthy < revisionSince) {
        reason = `only pre-revision caches available, before ${revisionSince}`;
      } else if (lastEverHealthy === null) {
        reason = 'no cache ever met the floor';
      } else {
        reason = `older than ${MAX_RESTORE_AGE_DAYS} days`;
      }
      const staleMsg =
        `${key.toUpperCase()}: dead since ${deadSince} — not restored (${reason}); parser needs repair`;
      console.error(`${logPrefix} ${staleMsg}`);
      errors.push(staleMsg);
      continue;
    }

    const cached = readJson<AdvisoryInfoMap>(mostRecent.path);
    if (!cached) {
      console.error(`${logPrefix} ${key.toUpperCase()}: cache at ${mostRecent.path} unreadable`);
      continue;
    }

    const year = Number(runDate.slice(0, 4));
    const have = new Set(
      indicators.filter((i) => i.source === `advisories_${key}`).map((i) => i.countryIso3),
    );
    const cachedLoose = loose(cached);
    const target = loose(advisoryInfo);
    let restored = 0;
    for (const [iso3, entry] of Object.entries(cachedLoose)) {
      const info = entry?.[key];
      if (!info || typeof info.level !== 'number') continue;
      // Copy only rows that day FETCHED. The source day met the floor on its
      // genuine rows, but it can also hold rows it had restored itself (a
      // mixed day such as dk 2026-12-13: 31 fetched + 216 restored from the
      // bad 2026-12-12); copying those would re-publish them under the
      // newer day's name.
      if (info.restoredFrom || isInvalidatedEntry(key, mostRecent.date, undefined, invalidations)) continue;
      if (!have.has(iso3)) {
        indicators.push({
          countryIso3: iso3,
          indicatorName: `advisory_level_${key}`,
          value: info.level,
          year,
          source: `advisories_${key}`,
        });
        restored++;
      }
      if (!target[iso3]) target[iso3] = {};
      if (!target[iso3][key]) {
        // restoredFrom marks the row as not fetched today: the archive scan
        // above skips it, and the UI can show its provenance. The scoring
        // engine never reads it. Only genuine rows reach this point, so the
        // date is always the source day's own.
        target[iso3][key] = { ...info, restoredFrom: mostRecent.date };
      }
    }
    console.warn(
      `${logPrefix} ${key.toUpperCase()}: restored ${restored} countries from ` +
      `${mostRecent.path} (healthy on ${mostRecent.date}, ${age}d old)`,
    );
  }

  if (knownUnavailable.length > 0) {
    console.log(
      `${logPrefix} Known unavailable sources, not errors (config/unavailable-issuers.ts): ` +
      knownUnavailable.join('; '),
    );
  }
}
