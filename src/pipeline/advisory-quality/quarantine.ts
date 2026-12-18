import { findContradictions, type IssuerContradictions, type LevelTable } from './contradictions.js';

/**
 * Issuer quarantine: the decision (pure; the file work is in quarantine-stage.ts).
 *
 * The contradiction monitor existed since 2026-09-25 but only warned: on 2026-12-12 it
 * reported 35 contradictions for Denmark, exited 0, and the run was notified as OK. Now an
 * issuer at or above QUARANTINE_THRESHOLD is removed for the day BEFORE scoring.
 *
 * Calibration, every snapshot from 2026-10-17 to 2026-12-18 (63 days, ~30 issuers), with
 * the definition in contradictions.ts: the highest count any healthy issuer reached is 4
 * (uk), then sk 3, ee 2, it 2, everyone else 0-1. Denmark's fabricated days: 32 on
 * 2026-12-12 and 25 on each day after. 10 leaves a 2.5x margin on both sides.
 *
 * A count alone cannot see a SMALL issuer: Estonia covers 70 countries of which only 7 are
 * rated 3+ by the others, so even level 1 on every one of them is 7 contradictions. Hence a
 * second, relative rule: at least SMALL_ISSUER_MIN contradictions that are also at least
 * SMALL_ISSUER_SHARE of the dangerous countries the issuer covers. Over the same 63 days the
 * healthy issuers never met either half: no count above 4 (uk, 4 of 34 = 0.12), and the
 * highest share with more than one contradiction is 0.29 (ee, 2 of 7). On the 2026-12-11
 * data, forcing any issuer with 28 or more countries to level 1 everywhere trips one of the
 * two rules (ee 7/7, dk 7/7, hk 12/12, the large ones 30-35); ar and br (2-3 countries) stay
 * invisible to any statistical rule.
 */
export const QUARANTINE_THRESHOLD = 10;
export const SMALL_ISSUER_MIN = 5;
export const SMALL_ISSUER_SHARE = 0.75;

/** The one quarantine predicate, used by the pipeline stage and by the blocking backstop. */
export function exceedsQuarantine(c: Pick<IssuerContradictions, 'countries' | 'dangerous'>): boolean {
  const n = c.countries.length;
  return n >= QUARANTINE_THRESHOLD || (n >= SMALL_ISSUER_MIN && n >= SMALL_ISSUER_SHARE * c.dangerous);
}
/** An issuer is worth a warning once it has MORE than this many contradicted countries. */
export const CONTRADICTION_WARN_THRESHOLD = 3;
/**
 * More quarantined issuers than this in one run is not a few broken parsers, it is a broken
 * reference (or a broken check): the run fails and nothing is published.
 */
export const MAX_QUARANTINED_ISSUERS = 3;

export interface QuarantinedIssuer {
  issuer: string;
  /** Contradicted countries when the issuer was picked. */
  contradictions: number;
  /** Countries the issuer covered. */
  rows: number;
  /** Of those, the ones the other governments rate 3 or more. */
  dangerous: number;
  examples: string[];
}

export interface QuarantineDecision {
  quarantined: QuarantinedIssuer[];
  /** True when more than MAX_QUARANTINED_ISSUERS were picked: nothing must be published. */
  fatal: boolean;
}

/**
 * Picks the issuers to quarantine, worst first, recounting after each pick with the picked
 * issuer removed from everyone's peers. One at a time, so an issuer is always judged against
 * peers that do not include an issuer already found faulty.
 */
export function decideQuarantine(table: LevelTable): QuarantineDecision {
  const quarantined: QuarantinedIssuer[] = [];
  const excluded = new Set<string>();
  for (;;) {
    // most contradicted first; the relative rule can pick an issuer that is not the first
    const worst = findContradictions(table, excluded).find(exceedsQuarantine);
    if (!worst) break;
    quarantined.push({
      issuer: worst.issuer,
      contradictions: worst.countries.length,
      rows: worst.rows,
      dangerous: worst.dangerous,
      examples: worst.countries.slice(0, 8),
    });
    excluded.add(worst.issuer);
  }
  return { quarantined, fatal: quarantined.length > MAX_QUARANTINED_ISSUERS };
}
