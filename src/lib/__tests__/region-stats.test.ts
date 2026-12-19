import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { PillarName, ScoredCountry } from '../../pipeline/types';
import {
  computeRegionStats,
  computeWorldStats,
  isAdvisedAgainst,
  pillarAverages,
  summarizeScores,
  HIGHLIGHT_SIZE,
} from '../region-stats';
import { scoredOnly } from '../score-status';

const MEASURED: Record<PillarName, string> = {
  conflict: 'gpi_overall',
  crime: 'gpi_safety_security',
  health: 'inform_health_access',
  governance: 'vdem_rule_of_law',
  environment: 'inform_natural',
};

/** A fixture place. `pillars` gives the 0-1 value per pillar; a pillar left out is estimated (no indicator). */
function place(
  iso3: string,
  score: number | null,
  pillars: Partial<Record<PillarName, number>> = {},
  levels: number[] = [],
): ScoredCountry {
  const names: PillarName[] = ['conflict', 'crime', 'health', 'governance', 'environment'];
  return {
    iso3,
    name: { en: iso3 },
    score,
    scoreDisplay: score === null ? null : Math.round(score),
    scoreStatus: score === null ? 'insufficient_data' : 'scored',
    pillars: names.map((name) => ({
      name,
      score: pillars[name] ?? 0.45,
      weight: 0.2,
      dataCompleteness: name in pillars ? 1 : 0,
      indicators: name in pillars ? [{ name: MEASURED[name], rawValue: 1, normalizedValue: pillars[name]!, source: 'x', year: 2026 }] : [],
    })),
    advisories: Object.fromEntries(levels.map((level, i) => [['us', 'uk', 'ca', 'au', 'de', 'nl'][i], { level, text: '', source: '', url: '' }])),
    dataCompleteness: 1,
    lastUpdated: '2026-12-18',
    sources: [],
  } as unknown as ScoredCountry;
}

// Europe: ISL 8.9, CHE 8.4, ITA 7.6, FRA 7.5, ALB 6.9, UKR 3.6, plus VAT and SMR without a score.
const EUROPE = [
  place('ITA', 7.6, { conflict: 0.8, crime: 0.8, health: 0.9, governance: 0.7, environment: 0.6 }, [1, 2, 1]),
  place('ISL', 8.9, { conflict: 0.95, crime: 0.9, health: 0.95, governance: 0.9, environment: 0.7 }, [1, 1]),
  place('UKR', 3.6, { conflict: 0.1, crime: 0.5, health: 0.6, governance: 0.4, environment: 0.6 }, [4, 4, 4, 3]),
  place('CHE', 8.4, { conflict: 0.9, crime: 0.9, health: 0.95, governance: 0.95, environment: 0.8 }),
  place('FRA', 7.5, { conflict: 0.8, crime: 0.7, health: 0.9, governance: 0.8, environment: 0.7 }, [2, 2]),
  place('ALB', 6.9, { conflict: 0.8, crime: 0.6 }),
  place('VAT', null),
  place('SMR', null),
];
// Oceania: four scored places. ATA has no region.
const WORLD = [...EUROPE, place('AUS', 8.2), place('NZL', 8.5), place('FJI', 6.5), place('PNG', 4.9, {}, [3, 4]), place('TUV', null), place('ATA', null)];

describe('summarizeScores', () => {
  it('mean, median, range and bands of the displayed score', () => {
    const s = summarizeScores(scoredOnly(EUROPE));
    assert.equal(s.count, 6);
    assert.ok(Math.abs(s.mean! - (7.6 + 8.9 + 3.6 + 8.4 + 7.5 + 6.9) / 6) < 1e-9);
    assert.ok(Math.abs(s.median! - 7.55) < 1e-9);
    assert.equal(s.min, 3.6);
    assert.equal(s.max, 8.9);
    assert.deepEqual(s.bands, { danger: 1, high_caution: 0, moderate: 1, good: 2, excellent: 2 });
  });

  it('bands follow the printed figure: 6.96 prints 7.0 and counts as good', () => {
    assert.equal(summarizeScores(scoredOnly([place('AAA', 6.96)])).bands.good, 1);
  });

  it('is all null for no scored place', () => {
    const s = summarizeScores([]);
    assert.deepEqual([s.count, s.mean, s.median, s.min, s.max], [0, null, null, null, null]);
  });
});

describe('computeRegionStats', () => {
  const europe = computeRegionStats(WORLD, 'europe');

  it('counts every place, the scored ones and those with partial data', () => {
    assert.equal(europe.places, 8);
    assert.equal(europe.count, 6);
    assert.deepEqual(europe.partial.map((c) => c.iso3), ['SMR', 'VAT']);
    assert.equal(europe.count + europe.partial.length, europe.places);
  });

  it('lists scored places best first and picks disjoint safest and least safe', () => {
    assert.deepEqual(europe.scored.map((c) => c.iso3), ['ISL', 'CHE', 'ITA', 'FRA', 'ALB', 'UKR']);
    assert.deepEqual(europe.safest.map((c) => c.iso3), ['ISL', 'CHE', 'ITA']);
    assert.deepEqual(europe.leastSafe.map((c) => c.iso3), ['UKR', 'ALB', 'FRA']);
  });

  it('never repeats a place in both picks when the region is small', () => {
    const oceania = computeRegionStats(WORLD, 'oceania');
    assert.equal(oceania.count, 4);
    assert.equal(oceania.safest.length, HIGHLIGHT_SIZE);
    assert.deepEqual(oceania.leastSafe.map((c) => c.iso3), ['PNG']);
    const three = computeRegionStats([place('AUS', 8), place('NZL', 8.5), place('FJI', 6)], 'oceania');
    assert.deepEqual(three.leastSafe, []);
  });

  it('averages a pillar only where it is measured and names the weakest', () => {
    const gov = europe.pillars.find((p) => p.name === 'governance')!;
    assert.equal(gov.count, 5); // ALB's governance is estimated
    assert.ok(Math.abs(gov.mean! - (0.7 + 0.9 + 0.4 + 0.95 + 0.8) / 5) < 1e-9);
    assert.equal(europe.weakestPillar?.name, 'environment');
  });

  it('names no weakest pillar when nothing is measured or the two lowest print the same', () => {
    assert.equal(computeRegionStats(WORLD, 'oceania').weakestPillar, null);
    const tie = computeRegionStats([place('ITA', 7, { conflict: 0.6, crime: 0.6, health: 0.9 })], 'europe');
    assert.equal(tie.weakestPillar, null);
  });

  it('lists the places most governments advise against, lowest score first', () => {
    assert.deepEqual(europe.advisedAgainst.map((c) => c.iso3), ['UKR']);
    assert.deepEqual(computeRegionStats(WORLD, 'oceania').advisedAgainst.map((c) => c.iso3), ['PNG']);
  });

  it('copes with an empty region', () => {
    const asia = computeRegionStats(WORLD, 'asia');
    assert.deepEqual([asia.places, asia.count, asia.mean, asia.weakestPillar], [0, 0, null, null]);
    assert.deepEqual([asia.safest, asia.leastSafe, asia.advisedAgainst, asia.partial], [[], [], [], []]);
  });
});

describe('isAdvisedAgainst', () => {
  it('needs half of the governments with an advisory at level 4', () => {
    assert.equal(isAdvisedAgainst(place('A', 5, {}, [4, 4, 3, 2])), true);
    assert.equal(isAdvisedAgainst(place('A', 5, {}, [4, 3, 2])), false);
    assert.equal(isAdvisedAgainst(place('A', 5, {}, [])), false);
  });
});

describe('computeWorldStats', () => {
  const world = computeWorldStats(WORLD);

  it('keeps the three populations apart', () => {
    assert.equal(world.places, 14);
    assert.equal(world.count, 10);
    assert.equal(world.partial, 4);
    assert.equal(world.unassigned, 1);
    assert.equal(world.regions.reduce((n, r) => n + r.places, 0) + world.unassigned, world.places);
    assert.equal(world.regions.reduce((n, r) => n + r.count, 0), world.count);
  });

  it('orders the regions by average, those without a scored place last', () => {
    assert.deepEqual(world.regions.slice(0, 2).map((r) => r.region), ['europe', 'oceania']);
    assert.equal(world.regions.length, 6);
    assert.ok(world.regions.slice(2).every((r) => r.mean === null));
  });

  it('finds the extremes and the band mix of the whole snapshot', () => {
    assert.equal(world.safest?.iso3, 'ISL');
    assert.equal(world.leastSafe?.iso3, 'UKR');
    assert.equal(Object.values(world.bands).reduce((a, b) => a + b, 0), world.count);
  });

  it('pillar averages skip estimated pillars', () => {
    const conflict = pillarAverages(scoredOnly(WORLD)).find((p) => p.name === 'conflict')!;
    assert.equal(conflict.count, 6);
  });
});
