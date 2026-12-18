import { fetchAllSources } from './fetchers/index.js';
import { computeAllScores } from './scoring/engine.js';
import { loadCommunitySnapshot } from './scoring/community.js';
import { writeSnapshot } from './scoring/snapshot.js';
import { writeHistoryIndex } from './scoring/history.js';
import { readJson, getRawDir } from './utils/fs.js';
import { injectUcdpForDate } from './backfill.js';
import { aggregateVotes } from './sentiment/aggregate.js';
import { SENTIMENT_WINDOW_DAYS } from './sentiment/constants.js';
import { loadLegacyScoreLookup } from './sentiment/legacy-scores.js';
import { fetchVotes } from './sentiment/fetch-votes.js';
import { writeSentimentSnapshot, writeSentimentHistoryIndex, getSentimentDir } from './sentiment/snapshot.js';
import { computeNews } from './news/engine.js';
import { filterSortCap, cooldownKey } from './news/cooldown.js';
import { readNewsIndex, writeNewsDay, writeNewsIndex, rebuildRecent, pruneCooldowns } from './news/snapshot.js';
import { listSnapshotDates, loadSnapshot } from './scoring/snapshot.js';
import { runStalenessMonitor, worldbankIndicatorsUsedBy } from './staleness.js';
import { runAdvisoryQuarantine, formatQuarantineLog } from './advisory-quality/quarantine-stage.js';
import { drainSurgeDrops } from './fetchers/source-surge.js';
import type { WeightsConfig, RawSourceData } from './types.js';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export interface PipelineResult {
  success: boolean;
  countriesScored: number;
  sourcesSucceeded: number;
  sourcesTotal: number;
}

/**
 * Run the entire data pipeline: fetch -> score -> snapshot.
 *
 * @param dateOverride - Optional YYYY-MM-DD date string; defaults to today
 * @returns Pipeline result with success flag and counts
 */
export async function runPipeline(dateOverride?: string): Promise<PipelineResult> {
  const date = dateOverride || new Date().toISOString().slice(0, 10);
  // Captured before any fetch: the staleness monitor reads "a new INFORM edition was
  // stored during this run" from this instant.
  const runStartedAt = new Date().toISOString();
  console.log(`=== Pipeline run for ${date} ===`);

  // Load weights config
  const weightsPath = join(process.cwd(), 'src/pipeline/config/weights.json');
  const weightsConfig = readJson<WeightsConfig>(weightsPath);
  if (!weightsConfig) {
    console.error('FATAL: Could not load weights config from', weightsPath);
    return { success: false, countriesScored: 0, sourcesSucceeded: 0, sourcesTotal: 0 };
  }

  // Stage 1: Fetch
  console.log('\n--- Stage 1: Fetch ---');
  const fetchResults = await fetchAllSources(date);
  const sourcesSucceeded = fetchResults.filter((r) => r.success).length;
  const sourcesTotal = fetchResults.length;
  console.log(`Fetch summary: ${sourcesSucceeded}/${sourcesTotal} sources succeeded`);

  // Stage 2: Load raw data
  console.log('\n--- Stage 2: Load raw data ---');
  const rawDir = getRawDir(date);
  const rawDataMap = new Map<string, RawSourceData>();

  if (existsSync(rawDir)) {
    const parsedFiles = readdirSync(rawDir).filter((f) => f.endsWith('-parsed.json'));
    for (const file of parsedFiles) {
      const filePath = join(rawDir, file);
      const data = readJson<RawSourceData>(filePath);
      if (data) {
        rawDataMap.set(data.source, data);
        console.log(`  Loaded: ${data.source} (${data.indicators.length} indicators)`);
      }
    }
  }

  if (rawDataMap.size === 0) {
    console.error('ERROR: No raw data available — all fetchers failed and no cached data found');
    return { success: false, countriesScored: 0, sourcesSucceeded: 0, sourcesTotal };
  }

  // Stage 2b: advisory issuer quarantine (advisory-quality/quarantine-stage.ts). After every
  // tier is loaded and before anything is scored: an issuer that says "normal precautions"
  // where the other governments say "reconsider travel" on 10 or more countries (or on most of
  // the dangerous countries a small issuer covers) is removed for
  // the day from the files the engine reads, from the day's archive and from rawDataMap.
  // NOT wrapped in a non-fatal try/catch on purpose: if this check cannot run, the run must
  // not publish. Too many issuers at once is a hard failure for the same reason.
  console.log('\n--- Stage 2b: Advisory quarantine ---');
  const quarantine = runAdvisoryQuarantine({ date, rawDir, rawDataMap, surgeDropped: drainSurgeDrops() });
  for (const line of formatQuarantineLog(quarantine)) console.log(line);
  if (quarantine.fatal) {
    console.error('FATAL: advisory quarantine refused the run (see advisories-quarantine.json) — nothing scored');
    return { success: false, countriesScored: 0, sourcesSucceeded, sourcesTotal };
  }

  // Staleness monitor (formula v10, SPEC §6), non-fatal: it reads the years as published,
  // so it must run before the UCDP vintage injection below rewrites them. Writes
  // data/raw/<date>/staleness.json and pushes ntfy only when NTFY_TOPIC is set.
  try {
    await runStalenessMonitor({
      date,
      rawDataMap,
      runStartedAt,
      worldbankIndicators: worldbankIndicatorsUsedBy(weightsConfig),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[STALENESS] Monitor failed unexpectedly (non-fatal): ${message}`);
  }

  // v9.1 (SHIP-SPEC 1.3): today's ucdp-parsed.json holds ALL years 1989-latest
  // per country (fetchUcdp always dumps the full consolidated OWID mirror) —
  // without this injection the engine's rawByName Map.set would keep an
  // ARBITRARY year's row per country. Select the correct current-year vintage,
  // mirroring the same injection backfill.ts applies per historical date.
  injectUcdpForDate(date, rawDataMap);

  console.log(`Loaded ${rawDataMap.size} source(s) with raw data`);

  // Stage 2c: Sentiment — runs BEFORE scoring (formula v10, SPEC §6 "Run order").
  // The engine applies the community adjustment from data/sentiment/latest.json, so the
  // file must hold today's aggregation; run after scoring it would lag one day and the
  // first adjustments would surface as score-jump news the day after the switch. The
  // aggregator anchors each vote on its stored score (or the score history for legacy
  // rows), so it needs nothing from today's scoring.
  // Display-only community sentiment (D-06/D-14): wrapped so ANY failure here
  // (missing CF credentials, D1 unreachable, unexpected error) only warns and
  // never changes PipelineResult.success or aborts the run.
  console.log('\n--- Stage 2c: Sentiment ---');
  try {
    // Only votes inside SENTIMENT_WINDOW_DAYS are read (Pitfall 8: D1 free-tier rows-read budget).
    const cutoff = Math.floor(Date.now() / 1000) - SENTIMENT_WINDOW_DAYS * 86_400;
    const { ok, rows } = await fetchVotes(cutoff);

    if (ok) {
      // Votes stored with their score need no lookup; legacy rows are anchored to the score live
      // when they were cast (frozen data/sentiment/legacy-anchors.json, else the per-day snapshots).
      const { lookup } = loadLegacyScoreLookup(rows);
      const { snapshot, droppedVotes } = aggregateVotes(rows, lookup, Date.now());
      writeSentimentSnapshot(date, snapshot);
      writeSentimentHistoryIndex();
      const countries = Object.values(snapshot.countries);
      const activeCount = countries.filter((c) => c.status === 'active').length;
      console.log(
        `[Sentiment] ${countries.length} countries (${activeCount} active) from ${rows.length} vote(s); ${droppedVotes} unplaceable`,
      );
    } else {
      const latestPath = join(getSentimentDir(), 'latest.json');
      if (existsSync(latestPath)) {
        console.warn('[Sentiment] D1 read unavailable — keeping last-known data/sentiment/latest.json');
      } else {
        writeSentimentSnapshot(date, { generatedAt: new Date().toISOString(), countries: {} });
        console.warn(
          '[Sentiment] D1 read unavailable and no prior snapshot — wrote empty-but-valid data/sentiment/latest.json',
        );
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[Sentiment] Sentiment stage failed unexpectedly (non-fatal): ${message}`);
  }

  // Stage 3: Score
  console.log('\n--- Stage 3: Score ---');
  // Formula v10 community component (SPEC §5): the engine reads data/sentiment/latest.json,
  // written by the sentiment stage above in this same run. A missing or pre-v10 file means
  // no adjustment for anyone.
  const community = loadCommunitySnapshot();
  const scoredCountries = computeAllScores(rawDataMap, weightsConfig, date, { community });
  console.log(`Scored ${scoredCountries.length} countries`);

  // Log tier contribution summary. Grey countries (formula v10 insufficient_data) have no
  // official score and stay out of the average.
  const withScore = scoredCountries.filter((c): c is typeof c & { score: number } => c.score !== null);
  const avgScore = withScore.length > 0 ? withScore.reduce((sum, c) => sum + c.score, 0) / withScore.length : 0;
  console.log(`  Average score: ${avgScore.toFixed(1)} (over ${withScore.length} countries with an official score)`);
  console.log(`  Countries scored: ${withScore.length} of ${scoredCountries.length} (${scoredCountries.length - withScore.length} insufficient_data)`);

  // Log data completeness summary
  const avgCompleteness = scoredCountries.reduce((sum, c) => sum + c.dataCompleteness, 0) / scoredCountries.length;
  console.log(`  Average data completeness: ${(avgCompleteness * 100).toFixed(1)}%`);

  // Stage 4: Snapshot
  console.log('\n--- Stage 4: Snapshot ---');
  writeSnapshot(date, scoredCountries, fetchResults, weightsConfig.version);

  // Stage 5: History Index
  console.log('\n--- Stage 5: History Index ---');
  writeHistoryIndex();

  // Stage 7: Daily News / "Safety Movers" (display-only, must never abort the run).
  // Diffs today's snapshot against the most recent prior one; wrapped in try/catch so
  // ANY failure here only warns and never changes PipelineResult.success (mirrors Stage 6).
  console.log('\n--- Stage 7: News ---');
  try {
    const idx = readNewsIndex();
    const prevDates = listSnapshotDates().filter((d) => d < date);
    const prev = prevDates.length ? loadSnapshot(prevDates[prevDates.length - 1]) : null;
    const curr = loadSnapshot(date)!; // just written in Stage 4, guaranteed present
    const raw = computeNews(prev, curr, date);
    const kept = filterSortCap(raw, idx.cooldowns, date);
    for (const e of kept) idx.cooldowns[cooldownKey(e)] = date;
    writeNewsDay(date, kept);
    const recent = rebuildRecent(date);
    writeNewsIndex({
      generatedAt: new Date().toISOString(),
      lastProcessedDate: date,
      cooldowns: pruneCooldowns(idx.cooldowns, date, 90),
      recentEvents: recent,
    });
    console.log(`[News] ${kept.length} event(s) for ${date} (prev=${prev?.date ?? 'none'})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[News] Stage 7 failed unexpectedly (non-fatal): ${message}`);
  }

  console.log(
    `\n=== Pipeline complete: ${scoredCountries.length} countries scored, ${sourcesSucceeded}/${sourcesTotal} sources succeeded ===`,
  );

  return {
    success: sourcesSucceeded > 0,
    countriesScored: scoredCountries.length,
    sourcesSucceeded,
    sourcesTotal,
  };
}

// Auto-run when executed directly
const isMainModule =
  import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('run.ts');

if (isMainModule) {
  const dateArg = process.argv[2]; // optional: YYYY-MM-DD
  runPipeline(dateArg)
    .then((result) => {
      if (!result.success) process.exit(result.sourcesSucceeded === 0 ? 2 : 1);
    })
    .catch((err) => {
      console.error('Pipeline failed:', err);
      process.exit(2);
    });
}
