#!/usr/bin/env node
/**
 * scripts/correct-dk-no-history.ts
 *
 * One-off correction of the published history for 2026-12-12 .. 2026-12-17 (owner decision
 * 2026-12-18; precedent: scripts/correct-gum-ca-history.ts).
 *
 * What was wrong (src/pipeline/config/data-revision.ts rev 9, fetchers/advisory-invalidations.ts):
 *   - dk, 2026-12-12: um.dk answered 200 to every slug with pages that were not travel guides and
 *     the old parser read "no tier" as level 1: 247 fabricated rows.
 *   - dk, 2026-12-13..17: the floor, sized by that day, restored 216 of them daily
 *     (restoredFrom 2026-12-12).
 *   - no, 2026-12-15..17: Ukraine read as level 1 (normalizeNoLevel defaulted to 1).
 * Those rows entered the advisory consensus and moved about 150-175 scores by up to ~0.1.
 *
 * What this script does, per day:
 *   1. PROOF. Rescores the day's raw files exactly as committed at BASE_COMMIT with the current
 *      engine and requires every country object to come out byte-identical to the committed
 *      snapshot (see "Node" below for the one tolerated, listed residual). Nothing is corrected
 *      unless this holds for every day (and for the controls 2026-12-11 and 12-18).
 *      The engine's only wall-clock input is the freshness decay (`Date.now()` once per
 *      country); the run's clock is recovered per country from the committed `lastUpdated`
 *      (the engine read the clock 0-N ms before it wrote that stamp) and pinned.
 *   2. CORRECTION of the raw tier files (info + parsed), only these rows:
 *        dk 12-12      all 247 rows removed; then what the fixed pipeline does with a discarded
 *                      surge (source-surge.ts -> source-floor.ts): the rows FETCHED on the last
 *                      healthy day, 2026-12-11, are restored and marked restoredFrom 2026-12-11.
 *        dk 12-13..17  the 216 rows with restoredFrom 2026-12-12 removed.
 *        dk, all six   the fetched level-1 row (JAM) is the old parser's tierless fallback, not
 *                      a Danish statement: removed / not restored. 30 real rows remain, the
 *                      same 30 countries and levels the fixed parser fetched on 2026-12-18.
 *        no 12-15..17  UKR level 1 removed.
 *   3. RESCORE with the same engine, the same pinned clock, the same day's community snapshot
 *      and UCDP vintage. Envelope stamps (generatedAt, pipelineVersion, weightsVersion,
 *      dataRevision, fetchResults) and each country's lastUpdated are kept verbatim;
 *      `globalScore` is recomputed. A country may change only if one of its rows was touched:
 *      every other country is checked to rescore to what it was and keeps its committed bytes.
 *      (fetchResults therefore still describes the original run: tier2b's countriesFound and
 *      the floor messages are the record of what happened that day.)
 *   4. history-index.json: the points of those six dates are replaced in the LIVE file (global,
 *      countries, pillarHistory); every other date and `generatedAt` stay as they are, so the
 *      script can be re-applied on top of a newer index after the nightly run.
 *
 * Everything is derived from BASE_COMMIT (`git show`), never from the working tree, so the
 * result is the same whenever it runs: idempotent, a second run writes nothing.
 * The corrected files are first written to a staging directory for comparison; data/ is
 * touched only after all checks pass and only without --dry-run.
 *
 * Depends on src/pipeline/scoring (+ its imports: config/countries.ts, lib/regions.ts,
 * utils/fs.ts) and nothing in src/pipeline/fetchers or advisory-quality. The UCDP vintage
 * selection of backfill.ts (injectUcdpForDate) is re-implemented here for that reason. A file
 * of the engine that differs from BASE_COMMIT is reported; the proof then decides.
 *
 * Node: run on the pipeline's Node major (22). Math.pow, used for the final score, differs in
 * the last bits between V8 builds: on Node 25 about 36 countries a day fail the proof. Even on
 * Node 22 a few countries a day (BIH, BRA, MAR...) differ from the runner in the last 1-2 bits
 * of score/dataScore, everything else byte-identical; they are listed, and since countries
 * whose rows are not touched keep their committed bytes this never reaches the output.
 *
 * Usage:
 *   npx -y node@22 --import tsx scripts/correct-dk-no-history.ts --dry-run   # proof + staging + report
 *   npx -y node@22 --import tsx scripts/correct-dk-no-history.ts             # the same, then apply to data/
 *   options: --stage-dir <dir>   staging directory (default: $TMPDIR/correct-dk-no-history)
 *            --json <file>       write the per-day report as JSON
 * Not done here: commit, deploy, data/news/** (left as published).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { computeAllScores } from '../src/pipeline/scoring/engine.js';
import { parseCommunitySnapshot } from '../src/pipeline/scoring/community.js';
import { COUNTRIES } from '../src/pipeline/config/countries.js';
import type {
  AdvisoryInfo,
  DailySnapshot,
  RawIndicator,
  RawSourceData,
  ScoredCountry,
  WeightsConfig,
} from '../src/pipeline/types.js';

// ---------------------------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------------------------

/** The commit whose data/ is the published (uncorrected) history. All inputs are read from it. */
export const BASE_COMMIT = '87df155c';
export const AFFECTED_DATES = ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
/** Days that must rescore byte-identically and are never written. */
export const CONTROL_DATES = ['2026-12-11', '2026-12-18'];
const DK_SURGE_DATE = '2026-12-12';
const DK_LAST_HEALTHY_DATE = '2026-12-11';
const NO_BAD_DATES = ['2026-12-15', '2026-12-16', '2026-12-17'];
const DK_TIER = 'tier2b';
const NO_TIER = 'tier3b';
/** utils/fs.ts writeJson: larger files are written without indentation. */
const COMPACT_THRESHOLD_BYTES = 256_000;
/** How far before `lastUpdated` the engine's clock read is searched, in ms. */
const MAX_CLOCK_OFFSET_MS = 40;
/**
 * Largest relative difference of `score`/`dataScore` still counted as the same result. The final
 * score goes through Math.pow, the one engine operation whose last bits depend on the V8 build;
 * everything else in a country object must match byte for byte.
 */
const ULP_TOLERANCE = 1e-13;
/** Files the rescoring depends on; a difference from BASE_COMMIT is reported. */
const ENGINE_FILES = [
  'src/pipeline/scoring/engine.ts',
  'src/pipeline/scoring/normalize.ts',
  'src/pipeline/scoring/freshness.ts',
  'src/pipeline/scoring/max-age.ts',
  'src/pipeline/scoring/status.ts',
  'src/pipeline/scoring/coverage.ts',
  'src/pipeline/scoring/community.ts',
  'src/pipeline/config/countries.ts',
  'src/pipeline/config/weights.json',
  'src/pipeline/config/source-tiers.json',
  'src/pipeline/utils/fs.ts',
  'src/pipeline/types.ts',
  'src/lib/regions.ts',
  'src/lib/score-status.ts',
  'src/lib/published-scores.ts',
];

const LOG = '[DK-NO-FIX]';
/** Node major of the pipeline workflow (.github/workflows/data-pipeline.yml). */
const EXPECTED_NODE_MAJOR = 22;

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

export type TierInfo = Record<string, Record<string, AdvisoryInfo & { restoredFrom?: string }>>;
export interface TierFiles {
  info: TierInfo;
  parsed: RawSourceData;
}
export interface RowChange {
  issuer: string;
  iso3: string;
  action: 'removed' | 'restored';
  level: number;
  why: string;
}
export interface HistoryIndexShape {
  generatedAt: string;
  global: Array<{ date: string; score: number }>;
  countries: Record<string, Array<{ date: string; score: number | null; dc?: number }>>;
  pillarHistory: Record<string, Record<string, Array<{ date: string; score: number }>>>;
}

// ---------------------------------------------------------------------------------------------
// Pure helpers (tested in scripts/lib/__tests__/correct-dk-no-history.test.ts)
// ---------------------------------------------------------------------------------------------

/** Same bytes as utils/fs.ts writeJson. */
export function serializeJson(data: unknown): string {
  let json = JSON.stringify(data);
  if (Buffer.byteLength(json, 'utf-8') <= COMPACT_THRESHOLD_BYTES) json = JSON.stringify(data, null, 2);
  return json + '\n';
}

/** Removes `issuer`'s rows for the countries `drop` selects, from info and parsed alike. */
export function removeIssuerRows(
  files: TierFiles,
  issuer: string,
  drop: (iso3: string, info: AdvisoryInfo & { restoredFrom?: string }) => string | null,
): RowChange[] {
  const changes: RowChange[] = [];
  const gone = new Set<string>();
  for (const [iso3, entry] of Object.entries(files.info)) {
    const row = entry?.[issuer];
    if (!row) continue;
    const why = drop(iso3, row);
    if (why === null) continue;
    changes.push({ issuer, iso3, action: 'removed', level: Number(row.level), why });
    gone.add(iso3);
    delete entry[issuer];
    // An entry left empty is dropped, as stripInvalidatedFromCache does.
    if (Object.keys(entry).length === 0) delete files.info[iso3];
  }
  const before = files.parsed.indicators.length;
  files.parsed.indicators = files.parsed.indicators.filter(
    (ind) => !(ind.source === `advisories_${issuer}` && gone.has(ind.countryIso3)),
  );
  const removedIndicators = before - files.parsed.indicators.length;
  if (removedIndicators !== gone.size) {
    throw new Error(
      `${issuer}: info and parsed disagree (${gone.size} info rows removed, ${removedIndicators} indicators)`,
    );
  }
  return changes;
}

/**
 * What source-floor.ts does when it restores an issuer from its last healthy day: every row
 * that day FETCHED is appended (indicator without fetchedAt, info marked restoredFrom).
 * `skip` leaves a row out (returns the reason) — used for the tierless level-1 fallback.
 */
export function restoreIssuerRows(
  files: TierFiles,
  issuer: string,
  healthyInfo: TierInfo,
  healthyDate: string,
  year: number,
  skip: (iso3: string, info: AdvisoryInfo & { restoredFrom?: string }) => boolean,
): RowChange[] {
  const changes: RowChange[] = [];
  for (const [iso3, entry] of Object.entries(healthyInfo)) {
    const row = entry?.[issuer];
    if (!row || typeof row.level !== 'number' || row.restoredFrom) continue;
    if (skip(iso3, row)) continue;
    if (files.info[iso3]?.[issuer]) throw new Error(`${issuer} ${iso3}: row still present, cannot restore over it`);
    files.parsed.indicators.push({
      countryIso3: iso3,
      indicatorName: `advisory_level_${issuer}`,
      value: row.level,
      year,
      source: `advisories_${issuer}`,
    } as RawIndicator);
    if (!files.info[iso3]) files.info[iso3] = {};
    files.info[iso3][issuer] = { ...row, restoredFrom: healthyDate };
    changes.push({ issuer, iso3, action: 'restored', level: row.level, why: `fetched on ${healthyDate}` });
  }
  return changes;
}

/** The old dk parser's "no tier found" fallback: a FETCHED level 1. Never a Danish statement. */
const isDkTierlessFallback = (info: AdvisoryInfo & { restoredFrom?: string }): boolean =>
  info.level === 1 && !info.restoredFrom;

/** The dk correction of one day's tier2b files (mutates `files`). */
export function correctDk(date: string, files: TierFiles, healthyInfo: TierInfo): RowChange[] {
  if (date === DK_SURGE_DATE) {
    const removed = removeIssuerRows(files, 'dk', (_iso3, info) => {
      if (info.level !== 1 || info.restoredFrom) throw new Error(`dk ${date}: unexpected row, not the level-1 surge`);
      return 'fabricated: surge of level-1 rows from non-guide pages';
    });
    const restored = restoreIssuerRows(
      files, 'dk', healthyInfo, DK_LAST_HEALTHY_DATE, Number(date.slice(0, 4)), (_iso3, info) => isDkTierlessFallback(info),
    );
    return [...removed, ...restored];
  }
  return removeIssuerRows(files, 'dk', (_iso3, info) => {
    if (info.restoredFrom === DK_SURGE_DATE) return `restored copy of a fabricated ${DK_SURGE_DATE} row`;
    if (info.restoredFrom) throw new Error(`dk ${date}: unexpected restoredFrom ${info.restoredFrom}`);
    if (isDkTierlessFallback(info)) return "old parser's tierless fallback (level 1 without evidence)";
    return null;
  });
}

/** The no correction of one day's tier3b files (mutates `files`). */
export function correctNo(date: string, files: TierFiles): RowChange[] {
  if (!NO_BAD_DATES.includes(date)) return [];
  return removeIssuerRows(files, 'no', (iso3, info) => {
    if (iso3 !== 'UKR' || info.level !== 1) throw new Error(`no ${date}: unexpected row ${iso3} level ${info.level}`);
    return 'Ukraine read as level 1 (parser default without a matching phrase)';
  });
}

/** snapshot.ts meanOfOfficialScores. */
export function meanOfOfficialScores(countries: ReadonlyArray<Pick<ScoredCountry, 'score'>>): number {
  const scores = countries.map((c) => c.score).filter((s): s is number => typeof s === 'number');
  if (scores.length === 0) return 0;
  return Math.round((scores.reduce((sum, s) => sum + s, 0) / scores.length) * 100) / 100;
}

function setPoint<T extends { date: string }>(points: T[], point: T): 'same' | 'replaced' | 'inserted' {
  const at = points.findIndex((p) => p.date >= point.date);
  if (at >= 0 && points[at].date === point.date) {
    if (JSON.stringify(points[at]) === JSON.stringify(point)) return 'same';
    points[at] = point;
    return 'replaced';
  }
  points.splice(at < 0 ? points.length : at, 0, point);
  return 'inserted';
}

function dropPoint(points: Array<{ date: string }> | undefined, date: string): boolean {
  if (!points) return false;
  const at = points.findIndex((p) => p.date === date);
  if (at < 0) return false;
  points.splice(at, 1);
  return true;
}

/**
 * Replaces the points of each snapshot's date in a history index (mutated in place), exactly
 * as history.ts writeHistoryIndex folds a snapshot. Other dates and `generatedAt` are left
 * alone. Returns the number of points that changed.
 */
export function patchHistoryIndex(
  index: HistoryIndexShape,
  snapshots: ReadonlyArray<Pick<DailySnapshot, 'date' | 'countries'>>,
): { changed: number; inserted: number; removed: number } {
  let changed = 0;
  let inserted = 0;
  let removed = 0;
  const count = (r: 'same' | 'replaced' | 'inserted'): void => {
    if (r === 'replaced') changed++;
    if (r === 'inserted') inserted++;
  };
  for (const snapshot of snapshots) {
    const date = snapshot.date;
    count(setPoint(index.global, { date, score: meanOfOfficialScores(snapshot.countries) }));
    for (const country of snapshot.countries) {
      const point: { date: string; score: number | null; dc?: number } = { date, score: country.score ?? null };
      if (country.dataCompleteness < 0.15) point.dc = country.dataCompleteness;
      count(setPoint((index.countries[country.iso3] ??= []), point));
      if (country.pillars && country.score !== null) {
        const pillars = (index.pillarHistory[country.iso3] ??= {});
        for (const pillar of country.pillars) {
          count(setPoint((pillars[pillar.name] ??= []), { date, score: pillar.score }));
        }
      } else {
        // A grey day carries no pillar points.
        for (const points of Object.values(index.pillarHistory[country.iso3] ?? {})) {
          if (dropPoint(points, date)) removed++;
        }
      }
    }
  }
  return { changed, inserted, removed };
}

/** A copy of the index without the points of `dates` (to prove nothing else changed). */
export function withoutDates(index: HistoryIndexShape, dates: ReadonlySet<string>): unknown {
  const keep = <T extends { date: string }>(points: T[]): T[] => points.filter((p) => !dates.has(p.date));
  return {
    generatedAt: index.generatedAt,
    global: keep(index.global),
    countries: Object.fromEntries(Object.entries(index.countries).map(([k, v]) => [k, keep(v)])),
    pillarHistory: Object.fromEntries(
      Object.entries(index.pillarHistory).map(([k, pillars]) => [
        k,
        Object.fromEntries(Object.entries(pillars).map(([p, v]) => [p, keep(v)])),
      ]),
    ),
  };
}

export function band(score: number | null): string {
  if (score === null) return 'grey';
  if (score < 5) return 'danger';
  if (score < 6) return 'high caution';
  if (score < 7) return 'moderate';
  if (score < 8) return 'good';
  return 'excellent';
}

// ---------------------------------------------------------------------------------------------
// Inputs from BASE_COMMIT
// ---------------------------------------------------------------------------------------------

const REPO = process.cwd();

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: REPO, encoding: 'utf-8', maxBuffer: 512 * 1024 * 1024 });
}

function baseText(path: string): string {
  return git(['show', `${BASE_COMMIT}:${path}`]);
}

function baseList(dir: string): string[] {
  return git(['ls-tree', '--name-only', `${BASE_COMMIT}`, `${dir}/`])
    .split('\n')
    .filter(Boolean)
    .map((p) => p.slice(dir.length + 1));
}

function parseChecked<T>(path: string, text: string): T {
  const value = JSON.parse(text) as T;
  if (serializeJson(value) !== text) {
    throw new Error(`${path}: parse + serialize is not byte-identical; this script would reformat it`);
  }
  return value;
}

/**
 * Warns when the engine or one of its inputs differs from BASE_COMMIT. Not fatal: the proof
 * below is the real check (a changed engine that no longer reproduces the published days
 * aborts the run there).
 */
function reportEngineState(): void {
  const dirty = git(['diff', '--name-only', BASE_COMMIT, '--', ...ENGINE_FILES]).trim();
  if (dirty === '') {
    console.log(`${LOG} engine files identical to ${BASE_COMMIT} (${ENGINE_FILES.length} files)`);
  } else {
    console.warn(
      `${LOG} WARNING: these engine files differ from ${BASE_COMMIT}; the reproduction proof decides whether that matters:\n` +
        dirty.split('\n').map((f) => `${LOG}   ${f}`).join('\n'),
    );
  }
}

interface DayInputs {
  date: string;
  /** file name -> text, every *-parsed.json and advisories*-info.json of the day at BASE_COMMIT. */
  rawText: Map<string, string>;
  snapshotText: string;
  snapshot: DailySnapshot;
  community: ReturnType<typeof parseCommunitySnapshot>;
}

function loadDay(date: string): DayInputs {
  const dir = `data/raw/${date}`;
  const rawText = new Map<string, string>();
  for (const name of baseList(dir).sort()) {
    if (name.endsWith('-parsed.json') || /^advisories(-tier\w+)?-info\.json$/.test(name)) {
      rawText.set(name, baseText(`${dir}/${name}`));
    }
  }
  const snapshotPath = `data/scores/${date}.json`;
  const snapshotText = baseText(snapshotPath);
  const community = parseCommunitySnapshot(JSON.parse(baseText(`data/sentiment/${date}.json`)));
  if (community === null) throw new Error(`data/sentiment/${date}.json is not a v10 community snapshot`);
  return { date, rawText, snapshotText, snapshot: parseChecked<DailySnapshot>(snapshotPath, snapshotText), community };
}

// ---------------------------------------------------------------------------------------------
// Rescoring (mirror of run.ts stages 2, UCDP injection, 3) with a pinned clock
// ---------------------------------------------------------------------------------------------

/** backfill.ts injectUcdpForDate, without its fetcher imports: one vintage, year <= run year. */
function injectUcdp(date: string, rawDataMap: Map<string, RawSourceData>, ucdpAllYears: RawSourceData): void {
  const byYear = new Map<number, RawIndicator[]>();
  for (const ind of ucdpAllYears.indicators) {
    if (!byYear.has(ind.year)) byYear.set(ind.year, []);
    byYear.get(ind.year)!.push(ind);
  }
  const years = [...byYear.keys()];
  if (years.length === 0) return;
  const runYear = Number(date.slice(0, 4));
  let best: number | null = null;
  for (const y of years) if (y <= runYear && (best === null || y > best)) best = y;
  if (best === null) best = Math.min(...years);
  rawDataMap.set('ucdp', { source: 'ucdp', fetchedAt: `${date}T00:00:00.000Z`, indicators: byYear.get(best)! });
}

function quietly<T>(fn: () => T): T {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = () => {};
  try {
    return fn();
  } finally {
    Object.assign(console, saved);
  }
}

/**
 * Scores one day from the given raw texts. `clock` is the value `Date.now()` returns for each
 * country (the engine reads it once per country, in COUNTRIES order).
 */
function scoreDay(
  day: DayInputs,
  rawText: ReadonlyMap<string, string>,
  infoDir: string,
  weights: WeightsConfig,
  clock: ReadonlyMap<string, number>,
): Map<string, ScoredCountry> {
  mkdirSync(infoDir, { recursive: true });
  const rawDataMap = new Map<string, RawSourceData>();
  let ucdpAllYears: RawSourceData | null = null;
  for (const [name, text] of rawText) {
    if (name.endsWith('-info.json')) {
      writeFileSync(join(infoDir, name), text, 'utf-8'); // the engine reads these from rawDir
      continue;
    }
    const data = JSON.parse(text) as RawSourceData;
    rawDataMap.set(data.source, data);
    if (name === 'ucdp-parsed.json') ucdpAllYears = data;
  }
  if (ucdpAllYears) injectUcdp(day.date, rawDataMap, ucdpAllYears);

  const order = COUNTRIES.map((c) => c.iso3);
  let calls = 0;
  const realNow = Date.now;
  Date.now = () => {
    const iso3 = order[calls++];
    const t = iso3 === undefined ? undefined : clock.get(iso3);
    if (t === undefined) throw new Error(`clock: unexpected Date.now() call #${calls} (${iso3 ?? 'past the last country'})`);
    return t;
  };
  let scored: ScoredCountry[];
  try {
    scored = quietly(() => computeAllScores(rawDataMap, weights, day.date, { rawDir: infoDir, community: day.community }));
  } finally {
    Date.now = realNow;
  }
  if (calls !== order.length) throw new Error(`clock: engine read the clock ${calls} times for ${order.length} countries`);
  return new Map(scored.map((c) => [c.iso3, c]));
}

export interface UlpResidual {
  iso3: string;
  committed: number;
  rescored: number;
}

interface Reproduction {
  /** Per country, the pinned engine clock that reproduces the committed country object. */
  clock: Map<string, number>;
  offsets: Map<number, number>; // offset ms -> number of countries
  /** Countries reproduced byte for byte. */
  exact: number;
  /** Countries identical except for the last bits of score/dataScore (<= ULP_TOLERANCE). */
  residuals: UlpResidual[];
}

const relDiff = (a: number | null, b: number | null): number =>
  a === b ? 0 : a === null || b === null ? Infinity : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b));

/** 'exact' = same bytes; 'ulp' = same bytes except score/dataScore within ULP_TOLERANCE. */
export function compareCountry(committed: ScoredCountry, rescored: ScoredCountry): 'exact' | 'ulp' | 'different' {
  const sameStamp = { ...rescored, lastUpdated: committed.lastUpdated };
  if (JSON.stringify(sameStamp) === JSON.stringify(committed)) return 'exact';
  const blank = (c: ScoredCountry): string => JSON.stringify({ ...c, score: 0, dataScore: 0 });
  if (
    blank(sameStamp) === blank(committed) &&
    relDiff(committed.score, rescored.score) <= ULP_TOLERANCE &&
    relDiff(committed.dataScore ?? null, rescored.dataScore ?? null) <= ULP_TOLERANCE
  ) {
    return 'ulp';
  }
  return 'different';
}

/**
 * The proof: finds, per country, the clock read (lastUpdated - 0..N ms) with which the current
 * engine reproduces the committed country object, byte for byte ('exact') or, failing that at
 * every offset, byte for byte except the last bits of score/dataScore ('ulp', listed by name).
 * Throws when any country does neither.
 */
function reproduce(day: DayInputs, weights: WeightsConfig, workDir: string): Reproduction {
  const committed = new Map(day.snapshot.countries.map((c) => [c.iso3, c]));
  const stamp = new Map(day.snapshot.countries.map((c) => [c.iso3, new Date(c.lastUpdated).getTime()]));
  const clock = new Map<string, number>();
  const offsets = new Map<number, number>();
  const ulp = new Map<string, { offset: number; rescored: number }>();
  let pending = COUNTRIES.map((c) => c.iso3);
  for (const iso3 of pending) if (!stamp.has(iso3)) throw new Error(`${day.date}: ${iso3} missing from the committed snapshot`);

  for (let offset = 0; offset <= MAX_CLOCK_OFFSET_MS && pending.length > 0; offset++) {
    const trial = new Map(clock);
    for (const iso3 of pending) trial.set(iso3, stamp.get(iso3)! - offset);
    const scored = scoreDay(day, day.rawText, join(workDir, 'orig', day.date), weights, trial);
    if (scored.size !== committed.size) {
      throw new Error(`${day.date}: rescoring gives ${scored.size} countries, the snapshot has ${committed.size}`);
    }
    const still: string[] = [];
    for (const iso3 of pending) {
      const verdict = compareCountry(committed.get(iso3)!, scored.get(iso3)!);
      if (verdict === 'exact') {
        clock.set(iso3, trial.get(iso3)!);
        offsets.set(offset, (offsets.get(offset) ?? 0) + 1);
        ulp.delete(iso3);
        continue;
      }
      if (verdict === 'ulp' && !ulp.has(iso3)) ulp.set(iso3, { offset, rescored: scored.get(iso3)!.score as number });
      still.push(iso3);
    }
    pending = still;
    // Only countries with no 'ulp' match yet justify searching further back.
    if (pending.every((iso3) => ulp.has(iso3)) && offset >= 3) break;
  }
  const different = pending.filter((iso3) => !ulp.has(iso3));
  if (different.length > 0) {
    throw new Error(
      `${day.date}: NOT REPRODUCIBLE for ${different.length} countries (clock searched 0..${MAX_CLOCK_OFFSET_MS} ms ` +
        `before lastUpdated): ${different.slice(0, 30).join(', ')}` +
        (Number(process.versions.node.split('.')[0]) !== EXPECTED_NODE_MAJOR
          ? `\nThis is Node ${process.versions.node}; the snapshots were produced on Node ${EXPECTED_NODE_MAJOR} and Math.pow differs between V8 builds. ` +
            `Run: npx -y node@${EXPECTED_NODE_MAJOR} --import tsx scripts/correct-dk-no-history.ts`
          : ''),
    );
  }
  const residuals: UlpResidual[] = [];
  for (const iso3 of pending) {
    const hit = ulp.get(iso3)!;
    clock.set(iso3, stamp.get(iso3)! - hit.offset);
    offsets.set(hit.offset, (offsets.get(hit.offset) ?? 0) + 1);
    residuals.push({ iso3, committed: committed.get(iso3)!.score as number, rescored: hit.rescored });
  }
  // With the committed objects kept for every untouched country, the rebuilt file must be the committed one.
  const rescored = scoreDay(day, day.rawText, join(workDir, 'orig', day.date), weights, clock);
  if (serializeJson(rebuildSnapshot(day, rescored, new Set())) !== day.snapshotText) {
    throw new Error(`${day.date}: the rebuilt file differs from the committed one`);
  }
  if (residuals.length === 0 && serializeJson(rebuildSnapshot(day, rescored, new Set(committed.keys()))) !== day.snapshotText) {
    throw new Error(`${day.date}: countries reproduce one by one but the fully rescored file differs from the committed one`);
  }
  return { clock, offsets, exact: committed.size - residuals.length, residuals };
}

function describeReproduction(r: Pick<Reproduction, 'exact' | 'residuals'>): string {
  if (r.residuals.length === 0) return `all ${r.exact} countries reproduce byte for byte`;
  return (
    `${r.exact} countries reproduce byte for byte, ${r.residuals.length} only up to the last bits of score/dataScore: ` +
    r.residuals.map((x) => `${x.iso3} ${x.committed} vs ${x.rescored}`).join(', ')
  );
}

/** The committed envelope and country order; rescored countries keep their committed lastUpdated. */
function rebuildSnapshot(
  day: DayInputs,
  scored: ReadonlyMap<string, ScoredCountry>,
  /** Countries taken from the rescoring; every other country keeps its committed object. */
  replace: ReadonlySet<string>,
): DailySnapshot {
  const countries = day.snapshot.countries.map((old) =>
    replace.has(old.iso3) ? { ...scored.get(old.iso3)!, lastUpdated: old.lastUpdated } : old,
  );
  const globalScore = meanOfOfficialScores(countries);
  return { ...day.snapshot, globalScore, countries };
}

// ---------------------------------------------------------------------------------------------
// Per-day correction
// ---------------------------------------------------------------------------------------------

interface DayResult {
  date: string;
  rowChanges: RowChange[];
  /** repo-relative path -> corrected text (raw tier files and the snapshot). */
  files: Map<string, string>;
  snapshot: DailySnapshot;
  report: DayReport;
}

interface DayReport {
  date: string;
  clockOffsets: Record<string, number>;
  reproducedExactly: number;
  ulpResiduals: UlpResidual[];
  /** Of those, the countries this correction rescored (their new value carries the same last-bit caveat). */
  ulpResidualsTouched: string[];
  rowsRemoved: Record<string, number>;
  rowsRestored: Record<string, number>;
  countriesTouched: number;
  countriesChanged: number;
  maxAbsChange: number;
  maxChangeCountry: string | null;
  meanAbsChange: number;
  globalScoreBefore: number;
  globalScoreAfter: number;
  bandChanges: Array<{ iso3: string; before: number | null; after: number | null; from: string; to: string }>;
  statusChanges: Array<{ iso3: string; from: string; to: string }>;
  changes: Array<{ iso3: string; before: number | null; after: number | null }>;
}

function correctDay(day: DayInputs, healthyDkInfo: TierInfo, weights: WeightsConfig, workDir: string): DayResult {
  const repro = reproduce(day, weights, workDir);

  const rawText = new Map(day.rawText);
  const files = new Map<string, string>();
  const rowChanges: RowChange[] = [];
  const tiers: Array<[string, (f: TierFiles) => RowChange[]]> = [
    [DK_TIER, (f) => correctDk(day.date, f, healthyDkInfo)],
    [NO_TIER, (f) => correctNo(day.date, f)],
  ];
  for (const [tier, correct] of tiers) {
    const infoName = `advisories-${tier}-info.json`;
    const parsedName = `advisories-${tier}-parsed.json`;
    const tierFiles: TierFiles = {
      info: parseChecked<TierInfo>(`${day.date}/${infoName}`, day.rawText.get(infoName)!),
      parsed: parseChecked<RawSourceData>(`${day.date}/${parsedName}`, day.rawText.get(parsedName)!),
    };
    const changes = correct(tierFiles);
    if (changes.length === 0) continue;
    rowChanges.push(...changes);
    for (const [name, value] of [[infoName, tierFiles.info], [parsedName, tierFiles.parsed]] as const) {
      const text = serializeJson(value);
      rawText.set(name, text);
      files.set(`data/raw/${day.date}/${name}`, text);
    }
  }

  // A country may change only if one of its rows was touched: every other country must
  // rescore to what it was (checked), and keeps its committed bytes.
  const touched = new Set(rowChanges.map((r) => r.iso3));
  const before = new Map(day.snapshot.countries.map((c) => [c.iso3, c]));
  const scored = scoreDay(day, rawText, join(workDir, 'corrected', day.date), weights, repro.clock);
  const ulpNames = new Set(repro.residuals.map((r) => r.iso3));
  for (const [iso3, c] of scored) {
    if (touched.has(iso3)) continue;
    const verdict = compareCountry(before.get(iso3)!, c);
    if (verdict === 'different' || (verdict === 'ulp' && !ulpNames.has(iso3))) {
      throw new Error(`${day.date}: ${iso3} changed although none of its rows was touched`);
    }
  }
  const snapshot = rebuildSnapshot(day, scored, touched);
  files.set(`data/scores/${day.date}.json`, serializeJson(snapshot));
  const report: DayReport = {
    date: day.date,
    clockOffsets: Object.fromEntries([...repro.offsets].map(([k, v]) => [`${k}ms`, v])),
    reproducedExactly: repro.exact,
    ulpResiduals: repro.residuals,
    ulpResidualsTouched: repro.residuals.filter((r) => touched.has(r.iso3)).map((r) => r.iso3),
    rowsRemoved: {},
    rowsRestored: {},
    countriesTouched: touched.size,
    countriesChanged: 0,
    maxAbsChange: 0,
    maxChangeCountry: null,
    meanAbsChange: 0,
    globalScoreBefore: day.snapshot.globalScore,
    globalScoreAfter: snapshot.globalScore,
    bandChanges: [],
    statusChanges: [],
    changes: [],
  };
  for (const r of rowChanges) {
    const bucket = r.action === 'removed' ? report.rowsRemoved : report.rowsRestored;
    bucket[r.issuer] = (bucket[r.issuer] ?? 0) + 1;
  }
  let sumAbs = 0;
  for (const after of snapshot.countries) {
    const old = before.get(after.iso3)!;
    if (old.scoreStatus !== after.scoreStatus) {
      report.statusChanges.push({ iso3: after.iso3, from: String(old.scoreStatus), to: String(after.scoreStatus) });
    }
    if (old.score === after.score) continue;
    report.countriesChanged++;
    report.changes.push({ iso3: after.iso3, before: old.score, after: after.score });
    if (band(old.score) !== band(after.score)) {
      report.bandChanges.push({ iso3: after.iso3, before: old.score, after: after.score, from: band(old.score), to: band(after.score) });
    }
    if (old.score !== null && after.score !== null) {
      const d = Math.abs(after.score - old.score);
      sumAbs += d;
      if (d > report.maxAbsChange) {
        report.maxAbsChange = d;
        report.maxChangeCountry = after.iso3;
      }
    }
  }
  report.meanAbsChange = report.countriesChanged > 0 ? sumAbs / report.countriesChanged : 0;
  return { date: day.date, rowChanges, files, snapshot, report };
}

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------

function writeAtomic(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, text, 'utf-8');
  renameSync(tmp, path);
}

function readIfExists(path: string): string | null {
  return existsSync(path) ? readFileSync(path, 'utf-8') : null;
}

function argValue(flag: string): string | undefined {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

function main(): void {
  const dryRun = process.argv.includes('--dry-run');
  const stageDir = argValue('--stage-dir') ?? join(tmpdir(), 'correct-dk-no-history');
  const jsonOut = argValue('--json');
  const workDir = join(stageDir, 'work');
  console.log(`${LOG} base ${BASE_COMMIT}, staging in ${stageDir}${dryRun ? ' (dry run: data/ is not written)' : ''}`);

  reportEngineState();
  const weights = JSON.parse(baseText('src/pipeline/config/weights.json')) as WeightsConfig;

  // 1. Controls: untouched days must rescore byte-identically.
  for (const date of CONTROL_DATES) {
    const repro = reproduce(loadDay(date), weights, workDir);
    console.log(
      `${LOG} ${date} control: ${describeReproduction(repro)} ` +
        `(clock offsets ${[...repro.offsets].map(([k, v]) => `${k}ms x${v}`).join(', ')})`,
    );
  }

  // 2. Proof + correction, per day.
  const healthyDkInfo = parseChecked<TierInfo>(
    'dk healthy day',
    baseText(`data/raw/${DK_LAST_HEALTHY_DATE}/advisories-${DK_TIER}-info.json`),
  );
  const results: DayResult[] = [];
  for (const date of AFFECTED_DATES) {
    const result = correctDay(loadDay(date), healthyDkInfo, weights, workDir);
    results.push(result);
    const r = result.report;
    console.log(
      `${LOG} ${date}: proof: ${describeReproduction({ exact: r.reproducedExactly, residuals: r.ulpResiduals })} ` +
        `(clock offsets ${Object.entries(r.clockOffsets).map(([k, v]) => `${k} x${v}`).join(', ')}); ` +
        `rows removed ${JSON.stringify(r.rowsRemoved)}, restored ${JSON.stringify(r.rowsRestored)}; ` +
        `${r.countriesChanged} scores changed (of ${r.countriesTouched} countries touched), ` +
        `max |d| ${r.maxAbsChange.toFixed(4)} (${r.maxChangeCountry}), mean |d| ${r.meanAbsChange.toFixed(4)}; ` +
        `global ${r.globalScoreBefore} -> ${r.globalScoreAfter}; ` +
        `band changes ${r.bandChanges.length}, status changes ${r.statusChanges.length}`,
    );
    for (const b of r.bandChanges) console.log(`${LOG}   band ${b.iso3}: ${b.before} (${b.from}) -> ${b.after} (${b.to})`);
    for (const s of r.statusChanges) console.log(`${LOG}   status ${s.iso3}: ${s.from} -> ${s.to}`);
  }

  // 3. Stage every corrected file for comparison.
  for (const result of results) {
    for (const [path, text] of result.files) writeAtomic(join(stageDir, 'staged', path), text);
  }

  // 4. History index: patch the six dates in the live file.
  const indexPath = join(REPO, 'data/scores/history-index.json');
  const indexText = readFileSync(indexPath, 'utf-8');
  const index = JSON.parse(indexText) as HistoryIndexShape;
  if (JSON.stringify(index) + '\n' !== indexText) throw new Error('history-index.json: parse + serialize is not byte-identical');
  const dates = new Set(AFFECTED_DATES);
  for (const date of dates) {
    if (!index.global.some((p) => p.date === date)) throw new Error(`history-index.json has no point for ${date}`);
  }
  const untouchedBefore = JSON.stringify(withoutDates(index, dates));
  const patch = patchHistoryIndex(index, results.map((r) => r.snapshot));
  if (JSON.stringify(withoutDates(index, dates)) !== untouchedBefore) {
    throw new Error('history-index.json: the patch changed a point outside the six dates');
  }
  const patchedIndexText = JSON.stringify(index) + '\n';
  writeAtomic(join(stageDir, 'staged', 'data/scores/history-index.json'), patchedIndexText);
  console.log(
    `${LOG} history-index.json (live file, generatedAt ${index.generatedAt}, last date ${index.global[index.global.length - 1].date}): ` +
      `${patch.changed} points replaced, ${patch.inserted} inserted, ${patch.removed} removed; every other date identical`,
  );

  if (jsonOut) writeAtomic(jsonOut, JSON.stringify({ base: BASE_COMMIT, days: results.map((r) => r.report), rows: results.map((r) => ({ date: r.date, rows: r.rowChanges })) }, null, 2) + '\n');

  // 5. Apply.
  const pending: Array<[string, string]> = [];
  for (const result of results) {
    for (const [path, text] of result.files) {
      const current = readIfExists(join(REPO, path));
      if (current === text) continue;
      if (current !== baseText(path)) {
        throw new Error(`${path}: the working tree file is neither the ${BASE_COMMIT} original nor the corrected one; not overwriting`);
      }
      pending.push([path, text]);
    }
  }
  if (patchedIndexText !== indexText) pending.push(['data/scores/history-index.json', patchedIndexText]);

  if (pending.length === 0) {
    console.log(`${LOG} data/ already holds the corrected history: nothing to write`);
    return;
  }
  if (dryRun) {
    console.log(`${LOG} dry run: ${pending.length} file(s) would be written:`);
    for (const [path] of pending) console.log(`${LOG}   ${path}`);
    return;
  }
  for (const [path, text] of pending) {
    writeAtomic(join(REPO, path), text);
    console.log(`${LOG} wrote ${path}`);
  }
  console.log(`${LOG} done: ${pending.length} file(s) written. Not committed.`);
}

const isMain = process.argv[1]?.endsWith('correct-dk-no-history.ts');
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(`${LOG} ABORTED, nothing written to data/: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
