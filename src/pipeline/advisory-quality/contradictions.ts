/**
 * Level-1 contradictions: the one definition shared by the pipeline's issuer quarantine
 * (quarantine.ts) and the post-publication backstop (scripts/check-advisory-quality.ts).
 *
 * An issuer CONTRADICTS the others on a country when it reports level <= 1 ("normal
 * precautions") while at least MIN_OTHER_ISSUERS other governments report on the same
 * country and their median is CONTRADICTION_MEDIAN_MIN or more ("reconsider travel"),
 * even after setting aside the single highest of them. It is the fingerprint of a parser
 * that writes level 1 when it finds no evidence.
 *
 * Why the highest peer is set aside: one issuer stuck at level 4 everywhere lifts the peer
 * median of thinly covered countries, and the HEALTHY issuers that say level 1 there start to
 * look like the faulty ones. Setting the top peer aside bounds that: with such an issuer
 * present, nobody's count can exceed what a plain median gives without it. Measured by
 * injecting a level-4-everywhere issuer into each of the 63 snapshots from 2026-10-17 to
 * 2026-12-18: the highest count of any real issuer stays 4 (uk), the same as without it.
 * A garbage level 1 can only lower a peer median, so it never adds to another issuer's count.
 *
 * The rule is slightly stricter than the plain median the monitor used until 2026-12-18:
 * Denmark's fabricated days count 32 and 25 here, 35 and 28 with the plain median.
 */

/** A level-<=1 entry is only judged when this many OTHER issuers cover the same country. */
export const MIN_OTHER_ISSUERS = 4;
/** ...and their median (highest one set aside) is at least this severe. */
export const CONTRADICTION_MEDIAN_MIN = 3;

/** iso3 -> issuer key -> unified level (1-4). */
export type LevelTable = Record<string, Record<string, number>>;

/** Anything shaped like an advisory info map or ScoredCountry.advisories. */
type IssuerEntries = Record<string, { level?: number | string } | undefined> | undefined | null;

function numericLevels(entries: IssuerEntries): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [issuer, info] of Object.entries(entries ?? {})) {
    if (info?.level === undefined || info.level === null || info.level === '') continue;
    const level = Number(info.level);
    if (Number.isFinite(level)) out[issuer] = level;
  }
  return out;
}

/** Level table of a snapshot (data/scores/<date>.json, public/scores.json). */
export function levelTableFromCountries(
  countries: ReadonlyArray<{ iso3: string; advisories?: unknown }>,
): LevelTable {
  const table: LevelTable = {};
  for (const c of countries) table[c.iso3] = numericLevels(c.advisories as IssuerEntries);
  return table;
}

/** Level table of one or more advisory info maps (advisories-*-info.json), merged. */
export function levelTableFromInfoMaps(maps: ReadonlyArray<object | null | undefined>): LevelTable {
  const table: LevelTable = {};
  for (const map of maps) {
    for (const [iso3, entries] of Object.entries((map ?? {}) as Record<string, IssuerEntries>)) {
      table[iso3] = { ...(table[iso3] ?? {}), ...numericLevels(entries) };
    }
  }
  return table;
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** True when the OTHER issuers rate this country 3 or more (enough peers, highest set aside). */
export function peersSayDangerous(levels: Record<string, number>, issuer: string): boolean {
  const others = Object.entries(levels)
    .filter(([k]) => k !== issuer)
    .map(([, l]) => l)
    .sort((a, b) => a - b);
  if (others.length < MIN_OTHER_ISSUERS) return false;
  others.pop(); // the single highest peer never decides (see the file comment)
  return median(others) >= CONTRADICTION_MEDIAN_MIN;
}

/** True when `issuer`'s level on this country is contradicted by the other issuers. */
export function isContradicted(levels: Record<string, number>, issuer: string): boolean {
  const own = levels[issuer];
  if (own === undefined || own > 1) return false;
  return peersSayDangerous(levels, issuer);
}

export interface IssuerContradictions {
  issuer: string;
  /** Countries on which the issuer is contradicted. */
  countries: string[];
  /** Countries the issuer covers at all. */
  rows: number;
  /**
   * Countries the issuer covers that the other governments rate 3 or more (same peer rule),
   * whatever the issuer itself says: the most contradictions it could have.
   */
  dangerous: number;
}

/**
 * Contradictions per issuer, most contradicted first. Issuers in `exclude` are treated as
 * absent: neither judged nor used as anyone's peer.
 */
export function findContradictions(table: LevelTable, exclude: ReadonlySet<string> = new Set()): IssuerContradictions[] {
  const perIssuer = new Map<string, IssuerContradictions>();
  for (const iso3 of Object.keys(table).sort()) {
    const levels: Record<string, number> = {};
    for (const [k, l] of Object.entries(table[iso3])) if (!exclude.has(k)) levels[k] = l;
    for (const issuer of Object.keys(levels)) {
      let rec = perIssuer.get(issuer);
      if (!rec) perIssuer.set(issuer, (rec = { issuer, countries: [], rows: 0, dangerous: 0 }));
      rec.rows++;
      if (!peersSayDangerous(levels, issuer)) continue;
      rec.dangerous++;
      if (levels[issuer] <= 1) rec.countries.push(iso3);
    }
  }
  return [...perIssuer.values()].sort(
    (a, b) => b.countries.length - a.countries.length || a.issuer.localeCompare(b.issuer),
  );
}
