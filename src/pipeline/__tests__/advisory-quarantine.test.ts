import { describe, it, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findContradictions, isContradicted, type LevelTable } from '../advisory-quality/contradictions.js';
import { decideQuarantine, exceedsQuarantine, QUARANTINE_THRESHOLD, MAX_QUARANTINED_ISSUERS } from '../advisory-quality/quarantine.js';
import { runAdvisoryQuarantine, formatQuarantineLog } from '../advisory-quality/quarantine-stage.js';
import { readQuarantineReport, ADVISORY_QUARANTINE_FILE } from '../advisory-quality/report.js';
import { enforcePerSourceFloors } from '../fetchers/source-floor.js';
import { computeAllScores } from '../scoring/engine.js';
import { readJson, writeJson } from '../utils/fs.js';
import type { RawIndicator, RawSourceData, WeightsConfig } from '../types.js';
import type { AdvisoryInfoMap } from '../fetchers/advisories.js';

/**
 * Issuer quarantine (incident 2026-12-12..18): the contradiction monitor saw Denmark say
 * "normal precautions" for 35 countries the other governments warn against, and only warned.
 * Now such an issuer is removed before scoring, from everything the day publishes and archives.
 */

const HEALTHY = ['us', 'uk', 'ca', 'au', 'de', 'nl', 'fr'];
const DANGEROUS = Array.from({ length: 30 }, (_, i) => `D${String(i).padStart(2, '0')}`); // peers say 4
const CALM = Array.from({ length: 40 }, (_, i) => `K${String(i).padStart(2, '0')}`); // peers say 1

/** A world of 70 countries where the healthy issuers agree; `extra` adds issuers on top. */
function world(extra: (iso3: string, dangerous: boolean) => Record<string, number> = () => ({})): LevelTable {
  const table: LevelTable = {};
  for (const iso3 of DANGEROUS) table[iso3] = { ...Object.fromEntries(HEALTHY.map((k) => [k, 4])), ...extra(iso3, true) };
  for (const iso3 of CALM) table[iso3] = { ...Object.fromEntries(HEALTHY.map((k) => [k, 1])), ...extra(iso3, false) };
  return table;
}
const counts = (table: LevelTable): Record<string, number> =>
  Object.fromEntries(findContradictions(table).map((r) => [r.issuer, r.countries.length]));

describe('contradictions: one definition', () => {
  it('level <=1 against a peer median >=3, with at least 4 peers', () => {
    assert.equal(isContradicted({ dk: 1, us: 4, uk: 4, ca: 3, au: 3, de: 3 }, 'dk'), true);
    assert.equal(isContradicted({ dk: 2, us: 4, uk: 4, ca: 3, au: 3, de: 3 }, 'dk'), false, 'level 2 is not a contradiction');
    assert.equal(isContradicted({ dk: 1, us: 4, uk: 4, ca: 4 }, 'dk'), false, 'only 3 peers');
    assert.equal(isContradicted({ dk: 1, us: 2, uk: 2, ca: 2, au: 4, de: 4 }, 'dk'), false, 'peer median 2');
  });

  it('the single highest peer never decides', () => {
    // peers [2,3,3,4]: median 3 with the top peer, and still 3 without it -> contradicted
    assert.equal(isContradicted({ dk: 1, us: 2, uk: 3, ca: 3, au: 4 }, 'dk'), true);
    // [2,2,4,4]: median 3 with the top peer, 2 without it -> one issuer at 4 must not make the difference
    assert.equal(isContradicted({ dk: 1, us: 2, uk: 2, ca: 4, au: 4 }, 'dk'), false);
  });
});

describe('quarantine: the decision', () => {
  it('quarantines a fail-open issuer (level 1 everywhere) and nobody else', () => {
    const table = world(() => ({ dk: 1 }));
    assert.equal(counts(table).dk, 30);
    const d = decideQuarantine(table);
    assert.deepEqual(d.quarantined.map((q) => q.issuer), ['dk']);
    assert.equal(d.quarantined[0].contradictions, 30);
    assert.equal(d.quarantined[0].rows, 70);
    assert.equal(d.quarantined[0].dangerous, 30);
    assert.equal(d.fatal, false);
  });

  it('does not quarantine at the calibrated healthy maxima (uk 4, sk 3, it 2, ee 2)', () => {
    const maxima: Record<string, number> = { uk: 4, sk: 3, it: 2, ee: 2 };
    const table = world((iso3, dangerous) => {
      const i = Number(iso3.slice(1));
      const out: Record<string, number> = {};
      for (const [k, n] of Object.entries(maxima)) {
        if (k === 'uk') continue;
        out[k] = dangerous && i < n ? 1 : dangerous ? 4 : 1;
      }
      return out;
    });
    for (let i = 0; i < maxima.uk; i++) table[DANGEROUS[i]].uk = 1;
    const c = counts(table);
    assert.deepEqual({ uk: c.uk, sk: c.sk, it: c.it, ee: c.ee }, maxima);
    assert.deepEqual(decideQuarantine(table), { quarantined: [], fatal: false });
    assert.ok(QUARANTINE_THRESHOLD > 2 * maxima.uk, 'margin over the healthy maximum');
  });

  it('just below the threshold is left alone, at the threshold is quarantined', () => {
    // level 1 on the first n dangerous countries, level 4 on the other 30 - n: the share stays under 75%
    const upTo = (n: number): LevelTable => world((iso3, dangerous) => ({ zz: dangerous && Number(iso3.slice(1)) >= n ? 4 : 1 }));
    assert.deepEqual(decideQuarantine(upTo(QUARANTINE_THRESHOLD - 1)).quarantined, []);
    assert.deepEqual(decideQuarantine(upTo(QUARANTINE_THRESHOLD)).quarantined.map((q) => q.issuer), ['zz']);
  });

  it('a small fail-open issuer is caught by share, a healthy one at the same count is not', () => {
    // Estonia-like: covers the 40 calm countries and only 7 dangerous ones, level 1 on all of them.
    const eeRows = (iso3: string, dangerous: boolean): Record<string, number> =>
      !dangerous || Number(iso3.slice(1)) < 7 ? { ee: 1 } : {};
    const small = world(eeRows);
    assert.equal(counts(small).ee, 7, 'below the absolute threshold');
    assert.deepEqual(decideQuarantine(small).quarantined.map((q) => q.issuer), ['ee']);
    // The real healthy figures: uk 4 of 34, ee 2 of 7, sk 3 of 23.
    assert.equal(exceedsQuarantine({ countries: Array(4).fill('X'), dangerous: 34 }), false);
    assert.equal(exceedsQuarantine({ countries: Array(2).fill('X'), dangerous: 7 }), false);
    assert.equal(exceedsQuarantine({ countries: Array(3).fill('X'), dangerous: 23 }), false);
    // a tiny issuer contradicted on everything it has is still left alone below 5 countries
    assert.equal(exceedsQuarantine({ countries: Array(4).fill('X'), dangerous: 4 }), false);
    assert.equal(exceedsQuarantine({ countries: Array(7).fill('X'), dangerous: 30 }), false, '7 of 30 is neither');
    // a large issuer that is not the most contradicted one is still found
    const two = world((iso3, dangerous) => ({
      big: dangerous && Number(iso3.slice(1)) < 9 ? 1 : dangerous ? 4 : 1, // 9 of 30: under both rules
      ...eeRows(iso3, dangerous),
    }));
    assert.deepEqual(decideQuarantine(two).quarantined.map((q) => q.issuer), ['ee']);
  });

  it("one issuer's garbage cannot get healthy issuers quarantined", () => {
    // Thin coverage: 4 healthy issuers, two of which really say level 1 for 20 calm-ish countries
    // the other two rate 2. A garbage issuer stuck at level 4 everywhere must not turn those
    // honest level 1s into contradictions.
    const thin: LevelTable = {};
    for (let i = 0; i < 20; i++) thin[`T${i}`] = { us: 1, uk: 1, ca: 2, au: 2, de: 4 };
    const before = decideQuarantine(thin);
    for (const iso3 of Object.keys(thin)) thin[iso3].zz = 4;
    const after = decideQuarantine(thin);
    assert.deepEqual(before.quarantined, []);
    assert.deepEqual(after.quarantined, [], 'us/uk stay; the level-4 spammer adds no contradiction');

    // And a level-1 spammer next to honest issuers takes only itself out.
    const table = world(() => ({ dk: 1 }));
    for (let i = 0; i < 4; i++) table[DANGEROUS[i]].uk = 1; // uk at its real healthy maximum
    assert.deepEqual(decideQuarantine(table).quarantined.map((q) => q.issuer), ['dk']);
  });

  it('many issuers at once is fatal, not a silent mass removal', () => {
    const bad = ['dk', 'no', 'se', 'fi', 'pl'].slice(0, MAX_QUARANTINED_ISSUERS + 1);
    const d = decideQuarantine(world(() => Object.fromEntries(bad.map((k) => [k, 1]))));
    assert.equal(d.quarantined.length, MAX_QUARANTINED_ISSUERS + 1);
    assert.equal(d.fatal, true);
    const ok = decideQuarantine(world(() => Object.fromEntries(bad.slice(0, MAX_QUARANTINED_ISSUERS).map((k) => [k, 1]))));
    assert.equal(ok.fatal, false);
  });
});

// ---- the stage, on real files ----

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const info = (level: number): { level: number; text: string; source: string; url: string } => ({
  level, text: `Level ${level}`, source: 'Test', url: 'https://example.test',
});
const indicator = (issuer: string, iso3: string, value: number): RawIndicator => ({
  countryIso3: iso3, indicatorName: `advisory_level_${issuer}`, value, year: 2026, source: `advisories_${issuer}`,
});

/** Real ISO3 codes so the engine scores them: 12 dangerous, 8 calm. */
const WAR = ['AFG', 'SYR', 'YEM', 'SOM', 'SSD', 'LBY', 'MLI', 'HTI', 'UKR', 'MMR', 'SDN', 'IRQ'];
const PEACE = ['ISL', 'JPN', 'CHE', 'NZL', 'PRT', 'AUT', 'SVN', 'FIN'];
const BASE = ['us', 'uk', 'ca', 'au'];
const TIER1 = ['de', 'nl'];

/** Writes one day's advisory files; `dk` = the Danish level for every country, or null for none. */
function writeDay(rawDir: string, dk: ((iso3: string) => number) | null, extraBad: string[] = []): Map<string, RawSourceData> {
  const tiers: Array<{ source: string; file: string; issuers: string[] }> = [
    { source: 'advisories', file: 'advisories', issuers: BASE },
    { source: 'advisories_tier1', file: 'advisories-tier1', issuers: TIER1 },
    { source: 'advisories_tier2b', file: 'advisories-tier2b', issuers: ['be', ...(dk ? ['dk'] : []), ...extraBad] },
  ];
  const map = new Map<string, RawSourceData>();
  for (const t of tiers) {
    const infoMap: Record<string, Record<string, unknown>> = {};
    const indicators: RawIndicator[] = [];
    for (const iso3 of [...WAR, ...PEACE]) {
      for (const issuer of t.issuers) {
        const truth = WAR.includes(iso3) ? 4 : 1;
        const level = issuer === 'dk' ? dk!(iso3) : extraBad.includes(issuer) ? 1 : truth;
        (infoMap[iso3] ??= {})[issuer] = info(level);
        indicators.push(indicator(issuer, iso3, level));
      }
    }
    const data: RawSourceData = { source: t.source, fetchedAt: '2026-12-12T03:00:00.000Z', indicators };
    writeJson(join(rawDir, `${t.file}-info.json`), infoMap);
    writeJson(join(rawDir, `${t.file}-parsed.json`), data);
    map.set(t.source, structuredClone(data));
  }
  return map;
}

function freshArchive(): string {
  const dir = mkdtempSync(join(tmpdir(), 'advisory-quarantine-'));
  tempDirs.push(dir);
  return dir;
}
const raw = (path: string): string => readFileSync(path, 'utf-8');

describe('quarantine stage', () => {
  it('strips the issuer from info files, parsed files, the scored data and the scores, and records it', () => {
    const base = freshArchive();
    const rawDir = join(base, '2026-12-12');
    const rawDataMap = writeDay(rawDir, () => 1); // Denmark: level 1 everywhere, as on 2026-12-12

    const report = runAdvisoryQuarantine({ date: '2026-12-12', rawDir, rawDataMap });

    assert.deepEqual(report.quarantined.map((q) => q.issuer), ['dk']);
    assert.equal(report.quarantined[0].contradictions, WAR.length);
    assert.equal(report.fatal, false);
    assert.equal(Object.keys(report.quarantined[0].removedLevels).length, WAR.length + PEACE.length);
    assert.deepEqual(readQuarantineReport(rawDir), report, 'the day\'s archive records it');

    // every advisory file of the day: no trace of the issuer, everyone else intact
    for (const f of ['advisories', 'advisories-tier1', 'advisories-tier2b']) {
      assert.doesNotMatch(raw(join(rawDir, `${f}-info.json`)), /"dk"/, `${f}-info.json`);
      assert.doesNotMatch(raw(join(rawDir, `${f}-parsed.json`)), /advisories_dk|advisory_level_dk/, `${f}-parsed.json`);
    }
    const tier2b = readJson<Record<string, Record<string, { level: number }>>>(join(rawDir, 'advisories-tier2b-info.json'))!;
    assert.equal(Object.keys(tier2b).length, WAR.length + PEACE.length);
    assert.equal(tier2b.UKR.be.level, 4);
    assert.equal(readJson<RawSourceData>(join(rawDir, 'advisories-tier2b-parsed.json'))!.indicators.length, 20);

    // the in-memory data the engine is about to score
    for (const data of rawDataMap.values()) {
      assert.ok(data.indicators.every((i) => i.source !== 'advisories_dk'));
    }
    assert.equal(rawDataMap.get('advisories_tier2b')!.indicators.length, 20);

    // and the scores themselves: no Danish advisory, no Danish source, anywhere
    const weights = readJson<WeightsConfig>(join(process.cwd(), 'src/pipeline/config/weights.json'))!;
    const scored = computeAllScores(rawDataMap, weights, '2026-12-12', { rawDir, community: null });
    const ukr = scored.find((c) => c.iso3 === 'UKR')!;
    assert.equal((ukr.advisories as Record<string, unknown>).dk, undefined);
    assert.equal((ukr.advisories as Record<string, { level: number }>).be.level, 4);
    assert.ok(scored.every((c) => !('dk' in (c.advisories as object))));
    assert.ok(scored.every((c) => !JSON.stringify(c.sources).includes('advisories_dk')));

    const log = formatQuarantineLog(report).join('\n');
    assert.match(log, /::warning::ADVISORY QUARANTINE: DK removed for 2026-12-12/);
  });

  it('the quarantined day can never size a floor or be restored', () => {
    const base = freshArchive();
    writeDay(join(base, '2026-12-11'), (iso3) => (WAR.includes(iso3) ? 4 : 2)); // healthy Denmark, 20 rows
    const badDir = join(base, '2026-12-12');
    runAdvisoryQuarantine({ date: '2026-12-12', rawDir: badDir, rawDataMap: writeDay(badDir, () => 1) });

    // next day: Denmark fetches nothing; the floor looks at the archive
    const indicators: RawIndicator[] = [];
    const advisoryInfo: AdvisoryInfoMap = {};
    const errors: string[] = [];
    enforcePerSourceFloors({
      logPrefix: '[TEST]', infoFile: 'advisories-tier2b-info.json', expectedIssuers: ['dk'], floors: { dk: 10 },
      indicators, advisoryInfo, errors, runDate: '2026-12-13', rawBaseDir: base, revisionSince: '2000-01-01', invalidations: [],
    });
    const dk = Object.values(advisoryInfo as Record<string, Record<string, { level: number; restoredFrom?: string }>>).map((e) => e.dk);
    assert.equal(dk.length, 20);
    assert.ok(dk.every((e) => e.restoredFrom === '2026-12-11'), 'restored from the healthy day, not the quarantined one');
    assert.ok(!dk.every((e) => e.level === 1));
    assert.match(errors[0], /historical max 20\)/);
  });

  it('a clean day changes nothing and still writes an (empty) report', () => {
    const rawDir = join(freshArchive(), '2026-12-11');
    const rawDataMap = writeDay(rawDir, (iso3) => (WAR.includes(iso3) ? 4 : 2));
    const before = raw(join(rawDir, 'advisories-tier2b-info.json'));
    const report = runAdvisoryQuarantine({ date: '2026-12-11', rawDir, rawDataMap });
    assert.deepEqual(report.quarantined, []);
    assert.equal(report.fatal, false);
    assert.equal(raw(join(rawDir, 'advisories-tier2b-info.json')), before);
    assert.equal(rawDataMap.get('advisories_tier2b')!.indicators.length, 40);
    assert.ok(readJson(join(rawDir, ADVISORY_QUARANTINE_FILE)));
  });

  it('too many issuers at once: fatal, files left as fetched, loud', () => {
    const rawDir = join(freshArchive(), '2026-12-12');
    const bad = ['ee', 'rs', 'sg'].slice(0, MAX_QUARANTINED_ISSUERS);
    const rawDataMap = writeDay(rawDir, () => 1, bad); // dk + MAX others = MAX + 1
    const before = raw(join(rawDir, 'advisories-tier2b-info.json'));
    const report = runAdvisoryQuarantine({ date: '2026-12-12', rawDir, rawDataMap });
    assert.equal(report.fatal, true);
    assert.equal(report.quarantined.length, MAX_QUARANTINED_ISSUERS + 1);
    assert.equal(raw(join(rawDir, 'advisories-tier2b-info.json')), before);
    assert.equal(readQuarantineReport(rawDir)!.fatal, true);
    assert.match(formatQuarantineLog(report).join('\n'), /::error::ADVISORY QUARANTINE: 4 issuers at once/);
  });

  it('records coverage surges discarded at fetch in the same report', () => {
    const rawDir = join(freshArchive(), '2026-12-12');
    const rawDataMap = writeDay(rawDir, null);
    const surge = { issuer: 'dk', infoFile: 'advisories-tier2b-info.json', runDate: '2026-12-12', count: 247, baseline: 31, level1Share: 1 };
    const report = runAdvisoryQuarantine({ date: '2026-12-12', rawDir, rawDataMap, surgeDropped: [surge] });
    assert.deepEqual(readQuarantineReport(rawDir)!.surgeDropped, [surge]);
    assert.match(formatQuarantineLog(report).join('\n'), /::warning::ADVISORY SURGE: DK discarded at fetch \(247 countries/);
  });
});
