import { describe, it, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enforcePerSourceFloors } from '../fetchers/source-floor.js';
import { detectSurge, drainSurgeDrops } from '../fetchers/source-surge.js';
import {
  ADVISORY_INVALIDATIONS,
  isInvalidatedEntry,
  stripInvalidatedFromCache,
  type AdvisoryInvalidation,
} from '../fetchers/advisory-invalidations.js';
import { writeJson } from '../utils/fs.js';
import type { RawIndicator } from '../types.js';
import type { AdvisoryInfoMap } from '../fetchers/advisories.js';

/**
 * The floor's upper side and its self-poisoning (incident 2026-12-12..18).
 *
 * Denmark normally covers 31 countries. On 2026-12-12 a fail-open parser produced 247 rows,
 * all level 1. The floor (a) accepted them, because only "too few" was a fault; (b) took 247
 * as the high-water mark, so the next day's 31 real rows were "below floor 149"; (c) restored
 * the 216 missing rows from the bad day; (d) counted those restored rows as coverage again
 * the day after. Fixtures reproduce that shape with a fake issuer in a throwaway directory.
 */

const INFO_FILE = 'test-tier-info.json';
const ISSUER = 'zz';
const SINCE = '2000-01-01'; // keep the revision cutoff out of these tests
const NO_INVALIDATIONS: AdvisoryInvalidation[] = [];

type Entry = { level: number; restoredFrom?: string };
const iso = (i: number): string => `C${String(i).padStart(3, '0')}`;

/** n countries starting at index `start`, levels from `levelOf`. */
function rows(n: number, levelOf: (i: number) => number, start = 0, restoredFrom?: string): Record<string, Entry> {
  const out: Record<string, Entry> = {};
  for (let i = start; i < start + n; i++) out[iso(i)] = { level: levelOf(i), ...(restoredFrom ? { restoredFrom } : {}) };
  return out;
}
const mixed = (i: number): number => (i % 10 === 0 ? 4 : i % 3 === 0 ? 1 : 2);

function infoMap(entries: Record<string, Entry>, issuer = ISSUER): AdvisoryInfoMap {
  const map: Record<string, unknown> = {};
  for (const [iso3, e] of Object.entries(entries)) {
    map[iso3] = { [issuer]: { ...e, text: `Level ${e.level}`, source: 'Test', url: 'https://example.test' } };
  }
  return map as AdvisoryInfoMap;
}

function today(entries: Record<string, Entry>, issuer = ISSUER): { indicators: RawIndicator[]; advisoryInfo: AdvisoryInfoMap } {
  const indicators: RawIndicator[] = Object.entries(entries).map(([iso3, e]) => ({
    countryIso3: iso3, indicatorName: `advisory_level_${issuer}`, value: e.level, year: 2026, source: `advisories_${issuer}`,
  }));
  return { indicators, advisoryInfo: infoMap(entries, issuer) };
}

const tempDirs: string[] = [];
function fixtureDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'source-floor-poison-'));
  tempDirs.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function enforce(
  rawBaseDir: string,
  runDate: string,
  day: { indicators: RawIndicator[]; advisoryInfo: AdvisoryInfoMap },
  invalidations: readonly AdvisoryInvalidation[] = NO_INVALIDATIONS,
  issuer = ISSUER,
): { errors: string[]; levels: Record<string, Entry> } {
  const errors: string[] = [];
  enforcePerSourceFloors({
    logPrefix: '[TEST]', infoFile: INFO_FILE, expectedIssuers: [issuer], floors: { [issuer]: 21 },
    indicators: day.indicators, advisoryInfo: day.advisoryInfo, errors, runDate, rawBaseDir,
    revisionSince: SINCE, invalidations,
  });
  const levels: Record<string, Entry> = {};
  for (const [iso3, e] of Object.entries(day.advisoryInfo as Record<string, Record<string, Entry>>)) {
    if (e[issuer]) levels[iso3] = e[issuer];
  }
  return { errors, levels };
}

describe('source-floor: a poisoned day', () => {
  it('named in the invalidation list, it neither raises the floor nor is restored', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-11', INFO_FILE), infoMap(rows(31, mixed)));
    writeJson(join(dir, '2026-12-12', INFO_FILE), infoMap(rows(247, () => 1))); // the bad day, as archived
    const bad: AdvisoryInvalidation[] = [{ issuer: ISSUER, from: '2026-12-12', through: '2026-12-12', reason: 'test' }];

    const day = today(rows(31, mixed));
    const { errors, levels } = enforce(dir, '2026-12-13', day, bad);

    assert.deepEqual(errors, [], '31 genuine rows are healthy: the bad day sizes nothing');
    assert.equal(Object.keys(levels).length, 31);
    assert.equal(day.indicators.length, 31);
    assert.ok(Object.values(levels).every((e) => !e.restoredFrom));
  });

  it('without the list entry it WOULD poison the floor (what happened in production)', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-11', INFO_FILE), infoMap(rows(31, mixed)));
    writeJson(join(dir, '2026-12-12', INFO_FILE), infoMap(rows(247, () => 1)));
    const { errors, levels } = enforce(dir, '2026-12-13', today(rows(31, mixed)));
    assert.match(errors[0], /below floor \(31 countries, floor 149, historical max 247\)/);
    assert.equal(Object.keys(levels).length, 247);
  });

  it('is never restored even when it is the only day that meets the floor', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-12', INFO_FILE), infoMap(rows(247, () => 1)));
    const bad: AdvisoryInvalidation[] = [{ issuer: ISSUER, from: '2026-12-12', through: '2026-12-18', reason: 'test' }];
    const day = today({});
    const { errors, levels } = enforce(dir, '2026-12-13', day, bad);
    assert.equal(Object.keys(levels).length, 0);
    assert.equal(day.indicators.length, 0);
    assert.ok(errors.some((e) => /not restored \(no cache ever met the floor\)/.test(e)), errors.join(' | '));
  });

  it('restored rows do not size the high-water mark', () => {
    const dir = fixtureDir();
    // 31 fetched + 216 restored: 247 entries in the file, 31 of them real
    writeJson(join(dir, '2026-12-13', INFO_FILE), infoMap({ ...rows(31, mixed), ...rows(216, () => 1, 31, '2026-12-12') }));
    const { errors, levels } = enforce(dir, '2026-12-14', today(rows(31, mixed)));
    assert.deepEqual(errors, [], 'high-water is 31 (floor 21), not 247 (floor 149)');
    assert.equal(Object.keys(levels).length, 31);
  });

  it('a restore copies only the rows its source day fetched itself', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-13', INFO_FILE), infoMap({ ...rows(31, mixed), ...rows(216, () => 1, 31, '2026-12-12') }));
    const day = today({}); // today's fetch collapsed
    const { levels } = enforce(dir, '2026-12-14', day);
    assert.equal(Object.keys(levels).length, 31, 'the 216 rows that day had only restored are not passed on');
    assert.ok(Object.values(levels).every((e) => e.restoredFrom === '2026-12-13'));
    assert.equal(day.indicators.length, 31);
  });
});

describe('source-floor: coverage surge', () => {
  it('a jump that is all level 1 is discarded and the last healthy day restored', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-11', INFO_FILE), infoMap(rows(31, mixed)));
    drainSurgeDrops();
    const day = today(rows(247, () => 1));
    const { errors, levels } = enforce(dir, '2026-12-12', day);

    assert.match(errors[0], /COVERAGE SURGE discarded \(247 countries against a 14-day best of 31, 100% level 1\)/);
    assert.equal(Object.keys(levels).length, 31, 'only the 31 rows of the healthy day remain');
    assert.ok(Object.values(levels).every((e) => e.restoredFrom === '2026-12-11'));
    assert.deepEqual(Object.values(levels).map((e) => e.level).sort(), Object.values(rows(31, mixed)).map((e) => e.level).sort());
    assert.equal(day.indicators.length, 31);
    const drops = drainSurgeDrops();
    assert.equal(drops.length, 1);
    assert.equal(drops[0].issuer, ISSUER);
  });

  it('a legitimate coverage recovery survives (cz 2026-11-03: 53 -> 198 after a partial outage)', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-10-31', INFO_FILE), infoMap(rows(198, mixed)));
    writeJson(join(dir, '2026-11-01', INFO_FILE), infoMap(rows(53, mixed)));
    writeJson(join(dir, '2026-11-02', INFO_FILE), infoMap(rows(53, mixed)));
    const day = today(rows(198, mixed));
    const { errors, levels } = enforce(dir, '2026-11-03', day);
    assert.deepEqual(errors, []);
    assert.equal(Object.keys(levels).length, 198);
    assert.ok(Object.values(levels).every((e) => !e.restoredFrom));
  });

  it('a parser repair that multiplies coverage survives when levels are mixed (ch 15 -> 176)', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-09-25', INFO_FILE), infoMap(rows(15, () => 1)));
    const { errors, levels } = enforce(dir, '2026-09-26', today(rows(176, mixed)));
    assert.deepEqual(errors, []);
    assert.equal(Object.keys(levels).length, 176);
  });

  it('detectSurge needs BOTH signals, and enough rows', () => {
    const ones = (n: number): number[] => Array(n).fill(1);
    assert.equal(detectSurge(ones(247), 31).surge, true);
    assert.equal(detectSurge(ones(31), 31).surge, false, 'no jump: an all-level-1 issuer at its usual size is not a surge');
    assert.equal(detectSurge([...ones(60), ...Array(10).fill(3)], 0).surge, false, 'Estonia-like 86% level 1 on a first day');
    assert.equal(detectSurge(ones(15), 0).surge, false, 'below SURGE_MIN_ROWS');
    assert.equal(detectSurge(ones(40), 0).surge, true, 'first-ever day, 40 countries all "normal precautions"');
    assert.equal(detectSurge(ones(56), 31).surge, false, 'within 1.5x + 10 of the recent best');
  });
});

describe('advisory-invalidations', () => {
  it('lists the dk and no days of the 2026-12 incident, inclusive on both ends', () => {
    assert.equal(isInvalidatedEntry('dk', '2026-12-11', undefined), false);
    assert.equal(isInvalidatedEntry('dk', '2026-12-12', undefined), true);
    assert.equal(isInvalidatedEntry('dk', '2026-12-18', undefined), true);
    assert.equal(isInvalidatedEntry('dk', '2026-12-19', undefined), false);
    assert.equal(isInvalidatedEntry('dk', '2026-12-19', '2026-12-12'), true, 'a later copy of a bad row');
    assert.equal(isInvalidatedEntry('no', '2026-12-14', undefined), false);
    assert.equal(isInvalidatedEntry('no', '2026-12-15', undefined), true);
    assert.equal(isInvalidatedEntry('be', '2026-12-12', undefined), false, 'other issuers keep their caches');
    assert.ok(ADVISORY_INVALIDATIONS.every((x) => x.from <= x.through));
  });

  it('strips invalidated rows from a cache reused wholesale, and nothing else', () => {
    const info = {
      UKR: { dk: { level: 1 }, be: { level: 4 } },
      AFG: { dk: { level: 1, restoredFrom: '2026-12-12' } },
      THA: { dk: { level: 2 }, no: { level: 1 } },
    };
    const ind = (issuer: string, iso3: string): RawIndicator => ({
      countryIso3: iso3, indicatorName: `advisory_level_${issuer}`, value: 1, year: 2026, source: `advisories_${issuer}`,
    });
    // a cache dated AFTER the range: only the row restored from a bad day goes
    const later = structuredClone(info);
    const laterInd = [ind('dk', 'UKR'), ind('be', 'UKR'), ind('dk', 'AFG'), ind('dk', 'THA')];
    assert.deepEqual(stripInvalidatedFromCache('2026-12-20', laterInd, later), { dk: 1 });
    assert.deepEqual(Object.keys(later).sort(), ['THA', 'UKR']);
    assert.deepEqual(laterInd.map((i) => `${i.source}:${i.countryIso3}`), ['advisories_dk:UKR', 'advisories_be:UKR', 'advisories_dk:THA']);
    // a cache dated inside the range: every dk and no row goes, be stays
    const inside = structuredClone(info);
    const insideInd = [ind('dk', 'UKR'), ind('be', 'UKR'), ind('dk', 'AFG'), ind('dk', 'THA'), ind('no', 'THA')];
    assert.deepEqual(stripInvalidatedFromCache('2026-12-16', insideInd, inside), { dk: 3, no: 1 });
    assert.deepEqual(inside, { UKR: { be: { level: 4 } } });
    assert.deepEqual(insideInd.map((i) => `${i.source}:${i.countryIso3}`), ['advisories_be:UKR']);
  });
});

/**
 * Serbia, 2026-10-17 onwards: the repaired parser returned 104 honest rows every day, the
 * floor stayed at 110 because its yardstick was 183 rows from 2026-03-27, written by a parser
 * that defaulted to level 1. Pre-revision days were already barred as a restore source; they
 * must not size the floor either.
 */
describe('a pre-revision count does not size the floor', () => {
  const REVISION = '2026-10-17';

  function run(dir: string, liveRows: number): string[] {
    const day = today(rows(liveRows, mixed));
    const errors: string[] = [];
    enforcePerSourceFloors({
      logPrefix: '[TEST]', infoFile: INFO_FILE, expectedIssuers: [ISSUER],
      indicators: day.indicators, advisoryInfo: day.advisoryInfo, errors,
      runDate: '2026-12-18', rawBaseDir: dir, revisionSince: REVISION, invalidations: NO_INVALIDATIONS,
    });
    return errors;
  }

  it('183 fabricated rows before the revision, 104 real ones since: 104 passes', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-03-27', INFO_FILE), infoMap(rows(183, () => 1)));
    writeJson(join(dir, '2026-10-17', INFO_FILE), infoMap(rows(104, mixed)));
    writeJson(join(dir, '2026-12-17', INFO_FILE), infoMap(rows(104, mixed)));
    assert.deepEqual(run(dir, 104), []);
  });

  it('a real collapse against the post-revision maximum is still a violation', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-03-27', INFO_FILE), infoMap(rows(183, () => 1)));
    writeJson(join(dir, '2026-12-17', INFO_FILE), infoMap(rows(104, mixed)));
    const errors = run(dir, 40);
    assert.match(errors[0], /below floor \(40 countries, floor 63, historical max 104\)/);
  });

  it('an issuer with rows only before the revision falls back to the absolute floor, and the message still dates its death', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-03-27', INFO_FILE), infoMap(rows(183, () => 1)));
    const errors = run(dir, 0);
    assert.match(errors[0], /COLLAPSED TO ZERO \(0 countries, floor 25, no cached history\)/);
    assert.match(errors[1], /dead since 2026-03-27 — not restored \(only pre-revision caches available/);
  });
});

/**
 * Known-unavailable issuers (config/unavailable-issuers.ts): a source behind a bot challenge
 * is not a daily "parser needs repair" error, and it must not hide a new failure elsewhere.
 */
describe('known-unavailable issuers', () => {
  const LISTED = [{ issuer: ISSUER, since: '2026-12-19', verifiedFrom: 'ci' as const, reason: 'bot challenge' }];

  function run(dir: string, day: { indicators: RawIndicator[]; advisoryInfo: AdvisoryInfoMap }, expected: string[]) {
    const errors: string[] = [];
    enforcePerSourceFloors({
      logPrefix: '[TEST]', infoFile: INFO_FILE, expectedIssuers: expected,
      indicators: day.indicators, advisoryInfo: day.advisoryInfo, errors,
      runDate: '2026-12-19', rawBaseDir: dir, revisionSince: SINCE, invalidations: NO_INVALIDATIONS, unavailable: LISTED,
    });
    return { errors, day };
  }

  it('listed, zero rows: no error, and no restore even from a healthy recent cache', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-17', INFO_FILE), infoMap(rows(60, mixed)));
    const { errors, day } = run(dir, today({}), [ISSUER]);
    assert.deepEqual(errors, []);
    assert.equal(day.indicators.length, 0);
  });

  it('an unlisted issuer failing on the same day is reported exactly as before', () => {
    const dir = fixtureDir();
    writeJson(join(dir, '2026-12-17', INFO_FILE), { ...infoMap(rows(60, mixed)), ...infoMap(rows(60, mixed, 100), 'yy') });
    const { errors } = run(dir, today({}), [ISSUER, 'yy']);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^YY: COLLAPSED TO ZERO/);
  });

  it('listed but back with plausible rows: kept, and the run says to update the list', () => {
    const dir = fixtureDir();
    const { errors, day } = run(dir, today(rows(60, mixed)), [ISSUER]);
    assert.equal(day.indicators.length, 60);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /listed as unavailable but returned 60 countries/);
  });

  it('listed and back as a level-1 flood: the surge check discards it, it stays absent', () => {
    const dir = fixtureDir();
    const { errors, day } = run(dir, today(rows(200, () => 1)), [ISSUER]);
    drainSurgeDrops();
    assert.equal(day.indicators.length, 0);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /COVERAGE SURGE discarded/);
  });
});

describe('known-unavailable issuers: the sub-fetcher error of a listed issuer', () => {
  it('is folded into the known line and leaves the errors; another issuer\'s error stays', () => {
    const dir = fixtureDir();
    const errors = [`${ISSUER.toUpperCase()}: The operation was aborted due to timeout`, 'YY: HTTP 500'];
    enforcePerSourceFloors({
      logPrefix: '[TEST]', infoFile: INFO_FILE, expectedIssuers: [ISSUER], floors: { [ISSUER]: 0 },
      indicators: [], advisoryInfo: {} as AdvisoryInfoMap, errors,
      runDate: '2026-12-19', rawBaseDir: dir, revisionSince: SINCE, invalidations: NO_INVALIDATIONS,
      unavailable: [{ issuer: ISSUER, since: '2026-12-19', verifiedFrom: 'ci', reason: 'bot challenge' }],
    });
    assert.deepEqual(errors, ['YY: HTTP 500']);
  });
});
