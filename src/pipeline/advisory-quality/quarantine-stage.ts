import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, writeJson } from '../utils/fs.js';
import type { RawSourceData } from '../types.js';
import type { SurgeDrop } from '../fetchers/source-surge.js';
import { levelTableFromInfoMaps } from './contradictions.js';
import { decideQuarantine, QUARANTINE_THRESHOLD, type QuarantineDecision } from './quarantine.js';
import { writeQuarantineReport, type AdvisoryQuarantineReport } from './report.js';

/**
 * Issuer quarantine stage: runs once per pipeline run, after every advisory tier is on disk
 * and before scoring.
 *
 * The scoring engine reads advisory LEVELS from data/raw/<date>/advisories-*-info.json and
 * the issuer's place in each country's source list from the *-parsed.json indicators, and
 * tomorrow's floor check reads the same info files as its archive. So a quarantined issuer is
 * removed from all three: the info files, the parsed files, and the in-memory rawDataMap the
 * engine is about to score. After that the issuer is simply absent for the day (no number,
 * no card on the country pages) and the day's archive holds none of its rows, so the day can
 * never become a high-water mark or a restore source. The removed levels are kept in the
 * report for the post-mortem.
 *
 * Nothing is restored in its place: showing no Danish advisory is true, and choosing an older
 * day to show instead is the floor's job, with its own age and health rules.
 */

type InfoMap = Record<string, Record<string, { level?: number | string } | undefined> | undefined>;

const isInfoFile = (f: string): boolean => /^advisories(-tier\w+)?-info\.json$/.test(f);
const isParsedFile = (f: string): boolean => /^advisories(-tier\w+)?-parsed\.json$/.test(f);

function belongsTo(ind: { source: string; indicatorName: string }, issuers: ReadonlySet<string>): boolean {
  const key = /^advisories_([a-z]{2})$/.exec(ind.source)?.[1] ?? /^advisory_level_([a-z]{2})$/.exec(ind.indicatorName)?.[1];
  return key !== undefined && issuers.has(key);
}

function stripIndicators(data: RawSourceData, issuers: ReadonlySet<string>): number {
  const before = data.indicators.length;
  data.indicators = data.indicators.filter((ind) => !belongsTo(ind, issuers));
  return before - data.indicators.length;
}

export interface QuarantineStageOptions {
  date: string;
  /** data/raw/<date>: the directory the tiers wrote and the engine will read. */
  rawDir: string;
  /** The loaded sources about to be scored; advisory indicators are stripped in place. */
  rawDataMap: Map<string, RawSourceData>;
  /** Coverage surges discarded at fetch time, recorded in the same report. */
  surgeDropped?: SurgeDrop[];
}

export function runAdvisoryQuarantine(opts: QuarantineStageOptions): AdvisoryQuarantineReport {
  const { date, rawDir, rawDataMap, surgeDropped = [] } = opts;
  const files = existsSync(rawDir) ? readdirSync(rawDir) : [];
  const infoFiles = files.filter(isInfoFile).sort();
  const infoMaps = new Map<string, InfoMap>();
  for (const f of infoFiles) {
    const map = readJson<InfoMap>(join(rawDir, f));
    if (map) infoMaps.set(f, map);
  }

  const decision: QuarantineDecision = decideQuarantine(levelTableFromInfoMaps([...infoMaps.values()]));
  const report: AdvisoryQuarantineReport = {
    date,
    threshold: QUARANTINE_THRESHOLD,
    quarantined: decision.quarantined.map((q) => ({ ...q, removedLevels: {} })),
    surgeDropped,
    fatal: decision.fatal,
  };

  if (decision.fatal) {
    // Too many at once to trust the judgement: leave the files as fetched for the
    // post-mortem. The caller fails the run, and the workflow's quality step fails on
    // `fatal` before anything is committed.
    writeQuarantineReport(rawDir, report);
    return report;
  }

  const issuers = new Set(decision.quarantined.map((q) => q.issuer));
  if (issuers.size > 0) {
    const byIssuer = new Map(report.quarantined.map((q) => [q.issuer, q]));
    for (const [f, map] of infoMaps) {
      let changed = false;
      for (const iso3 of Object.keys(map)) {
        const entry = map[iso3];
        if (!entry) continue;
        for (const issuer of Object.keys(entry)) {
          if (!issuers.has(issuer)) continue;
          const level = Number(entry[issuer]?.level);
          if (Number.isFinite(level)) byIssuer.get(issuer)!.removedLevels[iso3] = level;
          delete entry[issuer];
          changed = true;
        }
        if (Object.keys(entry).length === 0) delete map[iso3];
      }
      if (changed) writeJson(join(rawDir, f), map);
    }
    for (const f of files.filter(isParsedFile)) {
      const data = readJson<RawSourceData>(join(rawDir, f));
      if (data && Array.isArray(data.indicators) && stripIndicators(data, issuers) > 0) {
        writeJson(join(rawDir, f), data);
      }
    }
    for (const data of rawDataMap.values()) stripIndicators(data, issuers);
  }

  writeQuarantineReport(rawDir, report);
  return report;
}

/** Log lines for a report; `::warning::`/`::error::` lines become annotations in GitHub Actions. */
export function formatQuarantineLog(report: AdvisoryQuarantineReport): string[] {
  const lines: string[] = [];
  for (const s of report.surgeDropped) {
    lines.push(
      `::warning::ADVISORY SURGE: ${s.issuer.toUpperCase()} discarded at fetch (${s.count} countries against a recent best ` +
        `of ${s.baseline}, ${Math.round(s.level1Share * 100)}% level 1)`,
    );
  }
  const names = report.quarantined.map((q) => q.issuer.toUpperCase()).join(', ');
  if (report.fatal) {
    lines.push(
      `::error::ADVISORY QUARANTINE: ${report.quarantined.length} issuers at once (${names}) contradict the other ` +
        'governments. Too many to be single parser faults: nothing was removed and this run must not be published.',
    );
    return lines;
  }
  for (const q of report.quarantined) {
    lines.push(
      `::warning::ADVISORY QUARANTINE: ${q.issuer.toUpperCase()} removed for ${report.date}: level <=1 on ` +
        `${q.contradictions} of the ${q.dangerous} countries it covers where the other governments say 3 or more ` +
        `(e.g. ${q.examples.slice(0, 5).join(', ')}); threshold ${report.threshold}. Its source is not serving ` +
        'advisories or its parser is defaulting.',
    );
  }
  if (lines.length === 0) lines.push('Advisory quarantine: no issuer above the threshold, no coverage surge.');
  return lines;
}
