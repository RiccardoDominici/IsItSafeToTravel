import { join } from 'node:path';
import { readJson, writeJson } from '../utils/fs.js';
import type { SurgeDrop } from '../fetchers/source-surge.js';
import type { QuarantinedIssuer } from './quarantine.js';

/**
 * Per-run record of what the advisory safeguards removed, next to the info files in
 * data/raw/<date>/. Written on EVERY run (empty lists on a clean day), so a missing file
 * means the stage did not run. Read by the workflow's quality step (run summary, ntfy
 * title, and the hard failure when `fatal`) and by scripts/check-advisory-quality.ts.
 */
export const ADVISORY_QUARANTINE_FILE = 'advisories-quarantine.json';

export interface AdvisoryQuarantineReport {
  date: string;
  /** Contradicted-country count at which any issuer is quarantined (quarantine.ts has the small-issuer rule too). */
  threshold: number;
  /** Issuers stripped from today's files and scores, with the rows that were removed. */
  quarantined: Array<QuarantinedIssuer & { removedLevels: Record<string, number> }>;
  /** Issuers whose coverage surge was discarded at fetch time (source-surge.ts). */
  surgeDropped: SurgeDrop[];
  /**
   * True when too many issuers were quarantined at once. Nothing was stripped and the run
   * must not be published: the pipeline exits non-zero and the quality step fails.
   */
  fatal: boolean;
}

export function writeQuarantineReport(rawDir: string, report: AdvisoryQuarantineReport): void {
  writeJson(join(rawDir, ADVISORY_QUARANTINE_FILE), report);
}

export function readQuarantineReport(rawDir: string): AdvisoryQuarantineReport | null {
  return readJson<AdvisoryQuarantineReport>(join(rawDir, ADVISORY_QUARANTINE_FILE));
}
