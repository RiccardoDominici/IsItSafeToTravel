/**
 * Advisory-quality check on a published snapshot: a BLOCKING backstop plus a monitor.
 *
 * A hard "is the count high enough" floor (source-floor.ts) cannot see a
 * failure mode where an issuer keeps producing a PLAUSIBLE COUNT full of
 * WRONG or STALE values. This script watches for two signatures:
 *
 *   (a) Level-<=1 contradictions — an issuer reports "normal precautions"
 *       for a country where the other issuers say "reconsider travel" or
 *       worse. Definition and thresholds live in ONE place,
 *       src/pipeline/advisory-quality/ (contradictions.ts, quarantine.ts),
 *       shared with the pipeline's issuer quarantine, which removes such an
 *       issuer BEFORE scoring. Above CONTRADICTION_WARN_THRESHOLD: warning.
 *       At the quarantine rule (exceedsQuarantine): the issuer should not be in the
 *       snapshot at all, so the quarantine did not run or did not work —
 *       exit 1, and the workflow refuses to commit and deploy.
 *   (b) Frozen issuers — every one of an issuer's dated entries shares the
 *       EXACT SAME updatedAt date, weeks or months old. This is the
 *       fingerprint of source-floor.ts endlessly re-restoring the same
 *       stale cache (the failure MAX_RESTORE_AGE_DAYS now bounds). Warn-only.
 *
 * With --quarantine-report <path> (data/raw/<date>/advisories-quarantine.json)
 * the run's quarantine report is checked too: exit 1 when it is missing (the
 * quarantine stage did not run, so the day's raw files are unchecked and must
 * not be archived) or marked `fatal` (too many issuers at once).
 *
 * History: until 2026-12-18 this was warn-only and always exited 0. On
 * 2026-12-12 it reported 35 contradictions for Denmark (247 fabricated
 * level-1 rows), exited 0, and the run was notified as OK.
 *
 * Findings are printed as GitHub Actions `::warning::` / `::error::` lines
 * plus a Markdown table appended to $GITHUB_STEP_SUMMARY when running in CI.
 * Both also print to stdout unconditionally, so a local/manual run shows the
 * same report without any GitHub-specific environment.
 *
 * Usage: npx tsx scripts/check-advisory-quality.ts [path/to/scores.json] [--quarantine-report <path>]
 *   (snapshot defaults to public/scores.json)
 * Exit: 0 = publishable, 1 = blocked.
 */
import { appendFileSync } from 'node:fs';
import { readJson } from '../src/pipeline/utils/fs.js';
import type { DailySnapshot, AdvisoryInfo, ScoredCountry } from '../src/pipeline/types.js';
import {
  findContradictions as countContradictions,
  levelTableFromCountries,
  MIN_OTHER_ISSUERS,
  CONTRADICTION_MEDIAN_MIN,
} from '../src/pipeline/advisory-quality/contradictions.js';
import { CONTRADICTION_WARN_THRESHOLD, QUARANTINE_THRESHOLD, exceedsQuarantine } from '../src/pipeline/advisory-quality/quarantine.js';
import type { AdvisoryQuarantineReport } from '../src/pipeline/advisory-quality/report.js';

// --- (b) frozen-issuer thresholds ---
/** Below this many dated entries, "they're all the same date" is too small a sample to mean anything. */
const MIN_DATED_ENTRIES_FOR_FROZEN = 5;
/** The shared date must be at least this many days old. */
const FROZEN_MIN_AGE_DAYS = 30;

/** Whole-day difference between two YYYY-MM-DD dates. */
function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`);
  return Math.abs(Math.round(ms / 86_400_000));
}

/** ScoredCountry.advisories has a fixed-key type; issuer keys are iterated generically here. */
type LooseAdvisories = Record<string, AdvisoryInfo | undefined>;
const loose = (c: ScoredCountry): LooseAdvisories => c.advisories as unknown as LooseAdvisories;

interface ContradictionFinding {
  issuer: string;
  count: number;
  /** Countries the issuer covers that the other governments rate 3 or more. */
  dangerous: number;
  /** At or above the quarantine rule: must not be in a published snapshot. */
  blocking: boolean;
  examples: string[]; // iso3, capped
}

interface FrozenFinding {
  issuer: string;
  date: string;
  ageDays: number;
  entryCount: number;
}

/** (a) Issuers above the warning threshold, most contradicted first (shared definition). */
function findContradictions(countries: ScoredCountry[]): ContradictionFinding[] {
  return countContradictions(levelTableFromCountries(countries))
    .filter((r) => r.countries.length > CONTRADICTION_WARN_THRESHOLD || exceedsQuarantine(r))
    .map((r) => ({
      issuer: r.issuer,
      count: r.countries.length,
      dangerous: r.dangerous,
      blocking: exceedsQuarantine(r),
      examples: r.countries.slice(0, 8),
    }));
}

/** (b) Issuers whose every dated entry shares one updatedAt date, itself older than FROZEN_MIN_AGE_DAYS. */
function findFrozenIssuers(countries: ScoredCountry[], referenceDate: string): FrozenFinding[] {
  const datesByIssuer = new Map<string, Set<string>>();
  const countByIssuer = new Map<string, number>();

  for (const country of countries) {
    for (const [issuer, entry] of Object.entries(loose(country))) {
      if (!entry?.updatedAt) continue;
      const date = entry.updatedAt.slice(0, 10); // YYYY-MM-DD — ignore time-of-day jitter
      if (!datesByIssuer.has(issuer)) datesByIssuer.set(issuer, new Set());
      datesByIssuer.get(issuer)!.add(date);
      countByIssuer.set(issuer, (countByIssuer.get(issuer) ?? 0) + 1);
    }
  }

  const findings: FrozenFinding[] = [];
  for (const [issuer, dates] of datesByIssuer) {
    const entryCount = countByIssuer.get(issuer) ?? 0;
    if (dates.size !== 1 || entryCount < MIN_DATED_ENTRIES_FOR_FROZEN) continue;
    const [date] = dates;
    const ageDays = daysBetween(referenceDate, date);
    if (ageDays > FROZEN_MIN_AGE_DAYS) findings.push({ issuer, date, ageDays, entryCount });
  }
  return findings.sort((a, b) => b.ageDays - a.ageDays);
}

function buildMarkdownSummary(
  snapPath: string,
  referenceDate: string,
  contradictions: ContradictionFinding[],
  frozen: FrozenFinding[],
): string {
  const lines: string[] = [];
  lines.push('## Advisory quality check');
  lines.push('');
  lines.push(`Source: \`${snapPath}\` — reference date \`${referenceDate}\``);
  lines.push('');

  lines.push('### Level-≤1 contradictions');
  if (contradictions.length === 0) {
    lines.push(
      `No issuer has more than ${CONTRADICTION_WARN_THRESHOLD} countries where it reports <=1 while ` +
      `>=${MIN_OTHER_ISSUERS} other issuers (highest set aside) median >=${CONTRADICTION_MEDIAN_MIN} ` +
      `(blocking at ${QUARANTINE_THRESHOLD}, or at most of a small issuer's dangerous countries).`,
    );
  } else {
    lines.push('| Issuer | Contradicting countries (of dangerous ones covered) | Status | Examples |');
    lines.push('|---|---|---|---|');
    for (const f of contradictions) {
      const more = f.count > f.examples.length ? ', ...' : '';
      const status = f.blocking ? 'BLOCKING (quarantine rule)' : 'warning';
      lines.push(`| ${f.issuer.toUpperCase()} | ${f.count} of ${f.dangerous} | ${status} | ${f.examples.join(', ')}${more} |`);
    }
  }
  lines.push('');

  lines.push('### Frozen issuers');
  if (frozen.length === 0) {
    lines.push(`No issuer has all its dated entries stuck on one date older than ${FROZEN_MIN_AGE_DAYS} days.`);
  } else {
    lines.push('| Issuer | Stuck date | Age (days) | Dated entries |');
    lines.push('|---|---|---|---|');
    for (const f of frozen) {
      lines.push(`| ${f.issuer.toUpperCase()} | ${f.date} | ${f.ageDays} | ${f.entryCount} |`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

/** Problems with the run's quarantine report that must block publication. */
function checkQuarantineReport(reportPath: string): string[] {
  const report = readJson<AdvisoryQuarantineReport>(reportPath);
  if (!report) {
    return [`no quarantine report at ${reportPath}: the quarantine stage did not run, today's advisory files are unchecked`];
  }
  if (report.fatal) {
    const names = report.quarantined.map((q) => q.issuer.toUpperCase()).join(', ');
    return [`quarantine refused the run: ${report.quarantined.length} issuers at once (${names})`];
  }
  return [];
}

function main(): void {
  const args = process.argv.slice(2);
  const reportFlag = args.indexOf('--quarantine-report');
  const reportPath = reportFlag >= 0 ? args[reportFlag + 1] : undefined;
  if (reportFlag >= 0) args.splice(reportFlag, 2);
  const snapPath = args[0] ?? 'public/scores.json';
  const data = readJson<DailySnapshot>(snapPath);

  if (!data || !Array.isArray(data.countries) || data.countries.length === 0) {
    // An unreadable snapshot cannot be shown to be clean: block.
    console.log(`::error::check-advisory-quality: could not read a valid snapshot from ${snapPath}`);
    process.exit(1);
  }

  const referenceDate = data.date || new Date().toISOString().slice(0, 10);
  const contradictions = findContradictions(data.countries);
  const frozen = findFrozenIssuers(data.countries, referenceDate);
  const blocking: string[] = reportPath ? checkQuarantineReport(reportPath) : [];

  for (const f of contradictions) {
    const over = f.blocking;
    console.log(
      `::${over ? 'error' : 'warning'}::check-advisory-quality: ${f.issuer.toUpperCase()} reports level<=1 for ${f.count} countries ` +
      `where >=${MIN_OTHER_ISSUERS} other issuers (highest set aside) median >=${CONTRADICTION_MEDIAN_MIN}, of ${f.dangerous} such ` +
      `countries it covers (e.g. ${f.examples.slice(0, 5).join(', ')}) — parser may be defaulting instead of skipping`,
    );
    if (over) {
      blocking.push(
        `${f.issuer.toUpperCase()} is in the snapshot with ${f.count} contradictions on ${f.dangerous} dangerous countries (at or above the quarantine rule)`,
      );
    }
  }
  for (const f of frozen) {
    console.log(
      `::warning::check-advisory-quality: ${f.issuer.toUpperCase()} has all ${f.entryCount} dated entries stuck ` +
      `on ${f.date} (${f.ageDays}d old) — likely a stale source-floor restore or a dead parser`,
    );
  }

  let summary = buildMarkdownSummary(snapPath, referenceDate, contradictions, frozen);
  if (blocking.length > 0) {
    summary += `\n### Blocking\n${blocking.map((b) => `- ${b}`).join('\n')}\n`;
  }
  console.log('');
  console.log(summary);

  const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (stepSummaryPath) {
    try {
      appendFileSync(stepSummaryPath, `\n${summary}\n`, 'utf-8');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`::warning::check-advisory-quality: could not append to GITHUB_STEP_SUMMARY: ${msg}`);
    }
  }

  for (const b of blocking) console.log(`::error::check-advisory-quality: BLOCKED — ${b}`);
  process.exit(blocking.length > 0 ? 1 : 0);
}

main();
