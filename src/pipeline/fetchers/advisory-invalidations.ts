import type { RawIndicator, AdvisoryInfo } from '../types.js';

/**
 * Known-bad issuer-days in the advisory archive (data/raw/<date>/advisories-*-info.json).
 *
 * The archive is not only a record: source-floor.ts sizes each issuer's floor from it and
 * restores from it. A day on which an issuer published wrong rows therefore keeps acting
 * after the bug is fixed, unless the day is named here. An entry removes that issuer's
 * rows of those days from EVERY reader of the archive:
 *   - the high-water mark that sizes the floor,
 *   - the healthy-day scan and the rows copied by a restore,
 *   - the coverage-surge baseline,
 *   - the whole-tier "all sub-fetchers failed" cache copy.
 * Both the file's own date and an entry's `restoredFrom` are checked, so a later day that
 * merely re-published the bad rows is covered by the same range.
 *
 * Scope is one issuer; every other issuer's caches of the same days stay valid. That is
 * why this list exists next to DATA_REVISION_SINCE (config/data-revision.ts), which is a
 * global cutoff: moving it would throw away the good caches of all the other issuers.
 *
 * `from` and `through` are run dates, both INCLUSIVE. `through` must be the last day whose
 * cache was written by the code that had the bug. If a run with the old code lands after
 * `through` (the fix reached master later than planned), move `through` to that run's date.
 * Until that is done, such a day is trusted again for the rows it FETCHED itself (for `no`,
 * a Ukraine level 1 fetched by the old parser would become a restore source). The rows it
 * only restored stay ignored either way: their `restoredFrom` falls inside the range.
 * Days written by the fixed code never need an entry: the fixed parsers emit nothing without
 * evidence, a coverage surge is discarded before it is cached (source-surge.ts), and the
 * quarantine strips a bad issuer from the day's files (advisory-quality/).
 */
export interface AdvisoryInvalidation {
  issuer: string;
  /** First bad run date, inclusive (YYYY-MM-DD). */
  from: string;
  /** Last bad run date, inclusive (YYYY-MM-DD). */
  through: string;
  reason: string;
}

export const ADVISORY_INVALIDATIONS: readonly AdvisoryInvalidation[] = [
  {
    issuer: 'dk',
    from: '2026-12-12',
    through: '2026-12-18',
    reason:
      'um.dk answered 200 to all 248 slugs with pages that were not the travel guides; the ' +
      'extractor read "no tier" as level 1 (247 rows). From 2026-12-13 the floor, sized by ' +
      'that day, restored 216 of them daily.',
  },
  {
    issuer: 'no',
    from: '2026-12-15',
    through: '2026-12-18',
    reason:
      'regjeringen.no: Ukraine read as level 1 because normalizeNoLevel defaulted to 1 when ' +
      'no phrase matched (fetched 12-15 and 12-16, restored afterwards).',
  },
  // Rev 10. `through` is the last run written by the pre-fix parsers: move it forward if the
  // fix reaches master after a later scheduled run (see the note on `through` above).
  {
    issuer: 'ee',
    from: '2026-10-17',
    through: '2026-12-19',
    reason:
      'reisitargalt.vm.ee was read by keyword search over the raw HTML with a level-1 default: ' +
      '51 of 214 destination pages had a wrong level (United States and Singapore at 4, ' +
      'Afghanistan and Ukraine at 3). A restore from these days would republish them.',
  },
  {
    issuer: 'cz',
    from: '2026-10-17',
    through: '2026-12-19',
    reason:
      'mzv.gov.cz pages with an empty warning list and no "no warning" sentence were level 1 ' +
      '(Cameroon, China, Italy, Serbia, Chile, Panama). A restore from these days would ' +
      'republish those six rows.',
  },
];

/** True when `issuer`'s rows fetched on `date` are known to be wrong. */
export function isInvalidatedIssuerDay(
  issuer: string,
  date: string,
  list: readonly AdvisoryInvalidation[] = ADVISORY_INVALIDATIONS,
): boolean {
  return list.some((x) => x.issuer === issuer && date >= x.from && date <= x.through);
}

/**
 * True when one archived entry must be ignored: it was fetched on an invalidated day, or it
 * is a restored copy of a row fetched on one.
 */
export function isInvalidatedEntry(
  issuer: string,
  fileDate: string,
  restoredFrom: string | undefined,
  list: readonly AdvisoryInvalidation[] = ADVISORY_INVALIDATIONS,
): boolean {
  return (
    isInvalidatedIssuerDay(issuer, fileDate, list) ||
    (restoredFrom !== undefined && isInvalidatedIssuerDay(issuer, restoredFrom, list))
  );
}

type LooseInfo = Record<string, Record<string, AdvisoryInfo | undefined> | undefined>;

/** The YYYY-MM-DD directory of a path under data/raw/<date>/, or null. */
export function cacheDateOfPath(path: string): string | null {
  return /(\d{4}-\d{2}-\d{2})[\\/][^\\/]+$/.exec(path)?.[1] ?? null;
}

/**
 * Removes every invalidated entry of a cached tier (info map and parsed indicators, both
 * mutated in place) before the cache is reused as today's data. Returns the removed row
 * count per issuer. Used by the tiers' "all sub-fetchers failed" branch, which copies the
 * latest cache wholesale and so bypasses source-floor.ts.
 */
export function stripInvalidatedFromCache(
  cacheDate: string,
  indicators: RawIndicator[],
  info: object | null,
  list: readonly AdvisoryInvalidation[] = ADVISORY_INVALIDATIONS,
): Record<string, number> {
  const removed: Record<string, number> = {};
  const dropPairs = new Set<string>(); // `${issuer}:${iso3}`
  const dropIssuers = new Set(list.filter((x) => cacheDate >= x.from && cacheDate <= x.through).map((x) => x.issuer));

  if (info) {
    const looseInfo = info as LooseInfo;
    for (const [iso3, entry] of Object.entries(looseInfo)) {
      if (!entry) continue;
      for (const issuer of Object.keys(entry)) {
        if (!isInvalidatedEntry(issuer, cacheDate, entry[issuer]?.restoredFrom, list)) continue;
        delete entry[issuer];
        dropPairs.add(`${issuer}:${iso3}`);
        removed[issuer] = (removed[issuer] ?? 0) + 1;
      }
      if (Object.keys(entry).length === 0) delete looseInfo[iso3];
    }
  }

  for (let i = indicators.length - 1; i >= 0; i--) {
    const issuer = /^advisories_([a-z]{2})$/.exec(indicators[i].source)?.[1];
    if (!issuer) continue;
    if (dropIssuers.has(issuer) || dropPairs.has(`${issuer}:${indicators[i].countryIso3}`)) {
      indicators.splice(i, 1);
      if (!info) removed[issuer] = (removed[issuer] ?? 0) + 1;
    }
  }
  return removed;
}

/** stripInvalidatedFromCache for a cache file path, with one warning line when rows were removed. */
export function stripInvalidatedLogged(
  logPrefix: string,
  cachePath: string,
  indicators: RawIndicator[],
  info: object | null,
): void {
  const cacheDate = cacheDateOfPath(cachePath);
  if (!cacheDate) return;
  const removed = stripInvalidatedFromCache(cacheDate, indicators, info);
  const parts = Object.entries(removed).map(([issuer, n]) => `${issuer.toUpperCase()} ${n}`);
  if (parts.length > 0) {
    console.warn(`${logPrefix} Cache of ${cacheDate}: dropped invalidated issuer-day rows (${parts.join(', ')})`);
  }
}
