/**
 * Figures behind the regions hub, the six region pages and the global-safety page: how many places
 * a region holds, how many have an official score, the average and the range, the band mix, the
 * average of each pillar, the safest and least safe places, and the places most governments advise
 * against.
 *
 * WHY (2026-12-18 audit, point 5): those pages were a bare list or a single number. Everything a
 * reader could want to know about a region was already in the snapshot, just not computed.
 *
 * ONE population per figure, stated in the field docs, because three exist and must not be mixed
 * in one sentence:
 *  - every place of the snapshot (248), of which seven have no region (regions.ts: 'other');
 *  - places with an official score (score-status.ts scoredOnly): the population of the region
 *    lists (regions.ts getCountriesByRegion) and of snapshot.globalScore. Every average, range,
 *    band count and safest/least-safe pick here uses it, so a figure can never contradict the
 *    ranked list printed under it;
 *  - places without one ("partial data"), listed by name only: no number, no band, no rank.
 *
 * Pure: takes the countries as an argument, reads no file. Tested on fixtures.
 */
import type { PillarName, ScoredCountry } from '../pipeline/types';
import type { BandKey } from '../pipeline/news/types';
import { BAND_ORDER, getBand } from './bands';
import { getRegion, type Region } from './regions';
import { isScored, scoredOnly, type Scored } from './score-status';
import { isEstimatedPillar } from './pillar-presentation';

export const REGIONS: readonly Region[] = ['europe', 'asia', 'africa', 'americas', 'oceania', 'middle_east'];
export const PILLARS: readonly PillarName[] = ['conflict', 'crime', 'health', 'governance', 'environment'];

/** Entries in the "safest" and in the "least safe" pick of a region. */
export const HIGHLIGHT_SIZE = 3;

export interface ScoreSummary {
  /** Places with an official score. */
  count: number;
  /** Arithmetic mean of the official scores; null when count is 0. */
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  /** Places per band, on the displayed one-decimal score (bands.ts getBand). */
  bands: Record<BandKey, number>;
}

export interface PillarAverage {
  name: PillarName;
  /** Mean of the pillar (0-1) over the scored places where it is measured, not estimated; null when none. */
  mean: number | null;
  /** How many places that mean covers. */
  count: number;
}

export interface RegionStats extends ScoreSummary {
  region: Region;
  /** Every place mapped to the region, scored or not. */
  places: number;
  /** Scored places, best score first, iso3 as tie-break: the order of the region list. */
  scored: Scored<ScoredCountry>[];
  /** Places without an official score, in iso3 order (the caller sorts by localized name). */
  partial: ScoredCountry[];
  /** The top HIGHLIGHT_SIZE of `scored`. */
  safest: Scored<ScoredCountry>[];
  /** The bottom HIGHLIGHT_SIZE of `scored`, least safe first; never overlaps `safest` (empty in a region too small). */
  leastSafe: Scored<ScoredCountry>[];
  pillars: PillarAverage[];
  /** The pillar with the lowest average, when at least two pillars have one and they differ. */
  weakestPillar: PillarAverage | null;
  /** Scored places where at least half of the governments with an advisory are at level 4, lowest score first. */
  advisedAgainst: Scored<ScoredCountry>[];
}

export interface WorldStats extends ScoreSummary {
  /** Every place in the snapshot. */
  places: number;
  /** places - count. */
  partial: number;
  /** Places of the snapshot that belong to none of the six regions. */
  unassigned: number;
  pillars: PillarAverage[];
  /** The scored place with the highest and the lowest score. */
  safest: Scored<ScoredCountry> | null;
  leastSafe: Scored<ScoredCountry> | null;
  /** The six regions, highest average first (regions with no scored place last). */
  regions: RegionStats[];
}

const byScoreDesc = (a: Scored<ScoredCountry>, b: Scored<ScoredCountry>): number =>
  b.score - a.score || (a.iso3 < b.iso3 ? -1 : a.iso3 > b.iso3 ? 1 : 0);

function median(sortedAsc: number[]): number | null {
  if (sortedAsc.length === 0) return null;
  const mid = Math.floor(sortedAsc.length / 2);
  return sortedAsc.length % 2 === 1 ? sortedAsc[mid] : (sortedAsc[mid - 1] + sortedAsc[mid]) / 2;
}

export function summarizeScores(scored: ReadonlyArray<Scored<ScoredCountry>>): ScoreSummary {
  const values = scored.map((c) => c.score).sort((a, b) => a - b);
  const bands = Object.fromEntries(BAND_ORDER.map((b) => [b, 0])) as Record<BandKey, number>;
  for (const v of values) bands[getBand(v)]++;
  return {
    count: values.length,
    mean: values.length ? values.reduce((s, v) => s + v, 0) / values.length : null,
    median: median(values),
    min: values.length ? values[0] : null,
    max: values.length ? values[values.length - 1] : null,
    bands,
  };
}

/** Average of each pillar over the scored places where the pillar is measured (an estimated pillar is the engine's prior, not data). */
export function pillarAverages(scored: ReadonlyArray<Scored<ScoredCountry>>): PillarAverage[] {
  return PILLARS.map((name) => {
    const values: number[] = [];
    for (const c of scored) {
      const p = c.pillars.find((x) => x.name === name);
      if (p && !isEstimatedPillar(p) && Number.isFinite(p.score)) values.push(p.score);
    }
    return { name, count: values.length, mean: values.length ? values.reduce((s, v) => s + v, 0) / values.length : null };
  });
}

function weakestOf(pillars: PillarAverage[]): PillarAverage | null {
  const known = pillars.filter((p): p is PillarAverage & { mean: number } => p.mean !== null);
  if (known.length < 2) return null;
  const sorted = [...known].sort((a, b) => a.mean - b.mean);
  // Compared as printed (one decimal on the /10 scale): a "weakest" that prints the same as the next one is not one.
  return Math.round(sorted[0].mean * 100) === Math.round(sorted[1].mean * 100) ? null : sorted[0];
}

/** At least half of the governments that publish an advisory for the place are at level 4 (the rule of the countries-to-avoid hub, hub-data.ts). */
export function isAdvisedAgainst(c: ScoredCountry): boolean {
  const advisories = Object.values(c.advisories ?? {}).filter((a) => a != null);
  if (advisories.length === 0) return false;
  const level4 = advisories.filter((a) => Number(a.level) === 4).length;
  return level4 >= Math.ceil(advisories.length / 2);
}

export function computeRegionStats(countries: readonly ScoredCountry[], region: Region): RegionStats {
  const inRegion = countries.filter((c) => getRegion(c.iso3) === region);
  const scored = scoredOnly(inRegion).sort(byScoreDesc);
  const partial = inRegion.filter((c) => !isScored(c)).sort((a, b) => (a.iso3 < b.iso3 ? -1 : 1));
  const safest = scored.slice(0, HIGHLIGHT_SIZE);
  // Only places not already in `safest`: a four-place region has one "least safe" entry, not three overlapping ones.
  const rest = scored.slice(HIGHLIGHT_SIZE);
  const leastSafe = rest.slice(-HIGHLIGHT_SIZE).reverse();
  const pillars = pillarAverages(scored);
  return {
    region,
    places: inRegion.length,
    scored,
    partial,
    ...summarizeScores(scored),
    safest,
    leastSafe,
    pillars,
    weakestPillar: weakestOf(pillars),
    advisedAgainst: scored.filter(isAdvisedAgainst).sort((a, b) => a.score - b.score || (a.iso3 < b.iso3 ? -1 : 1)),
  };
}

export function computeWorldStats(countries: readonly ScoredCountry[]): WorldStats {
  const scored = scoredOnly(countries).sort(byScoreDesc);
  const regions = REGIONS.map((r) => computeRegionStats(countries, r)).sort(
    (a, b) => (b.mean ?? -Infinity) - (a.mean ?? -Infinity) || REGIONS.indexOf(a.region) - REGIONS.indexOf(b.region),
  );
  return {
    places: countries.length,
    partial: countries.length - scored.length,
    unassigned: countries.filter((c) => getRegion(c.iso3) === 'other').length,
    ...summarizeScores(scored),
    pillars: pillarAverages(scored),
    safest: scored[0] ?? null,
    leastSafe: scored.length > 1 ? scored[scored.length - 1] : null,
    regions,
  };
}
