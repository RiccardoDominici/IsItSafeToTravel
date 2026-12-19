import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  correctDk,
  correctNo,
  patchHistoryIndex,
  withoutDates,
  serializeJson,
  type HistoryIndexShape,
  type TierFiles,
} from '../../correct-dk-no-history.js';

const dkInfo = (level: number, restoredFrom?: string) => ({
  level,
  text: 't',
  source: 'Danish Ministry of Foreign Affairs',
  url: 'u',
  ...(restoredFrom ? { restoredFrom } : {}),
});
const ind = (iso3: string, issuer: string, value: number, fetchedAt?: string) => ({
  countryIso3: iso3,
  indicatorName: `advisory_level_${issuer}`,
  value,
  year: 2026,
  source: `advisories_${issuer}`,
  ...(fetchedAt ? { fetchedAt } : {}),
});
const tier = (info: TierFiles['info'], indicators: unknown[]): TierFiles => ({
  info,
  parsed: { source: 'advisories_tier2b', fetchedAt: 'x', indicators } as TierFiles['parsed'],
});
const be = { level: 2, text: 'b', source: 'be', url: 'u' };

describe('correct-dk-no-history: raw rows', () => {
  it('a restore day loses the rows restored from the surge and the tierless level 1, nothing else', () => {
    const files = tier(
      {
        AFG: { be, dk: dkInfo(1, '2026-12-12') },
        ESH: { dk: dkInfo(1, '2026-12-12') },
        JAM: { dk: dkInfo(1) },
        UKR: { be, dk: dkInfo(4) },
      },
      [ind('AFG', 'be', 2, 'f'), ind('UKR', 'be', 2, 'f'), ind('UKR', 'dk', 4, 'f'), ind('JAM', 'dk', 1, 'f'), ind('AFG', 'dk', 1), ind('ESH', 'dk', 1)],
    );
    const changes = correctDk('2026-12-14', files, {});
    assert.deepEqual(changes.map((c) => `${c.action} ${c.iso3}`), ['removed AFG', 'removed ESH', 'removed JAM']);
    assert.deepEqual(files.info, { AFG: { be }, UKR: { be, dk: dkInfo(4) } }); // ESH and JAM entries left empty are dropped
    assert.deepEqual(files.parsed.indicators, [ind('AFG', 'be', 2, 'f'), ind('UKR', 'be', 2, 'f'), ind('UKR', 'dk', 4, 'f')]);
    assert.deepEqual(correctDk('2026-12-14', files, {}), [], 'a second pass finds nothing');
  });

  it('the surge day gets the rows the last healthy day fetched, marked restoredFrom, without its level-1 fallback', () => {
    const files = tier(
      { AFG: { be, dk: dkInfo(1) }, UKR: { dk: dkInfo(1) }, JAM: { dk: dkInfo(1) } },
      [ind('AFG', 'be', 2, 'f'), ind('AFG', 'dk', 1, 'f'), ind('UKR', 'dk', 1, 'f'), ind('JAM', 'dk', 1, 'f')],
    );
    const healthy = { UKR: { dk: dkInfo(4) }, JAM: { dk: dkInfo(1) }, IRN: { dk: dkInfo(4, '2026-12-01') } };
    const changes = correctDk('2026-12-12', files, healthy);
    assert.equal(changes.filter((c) => c.action === 'removed').length, 3);
    assert.deepEqual(changes.filter((c) => c.action === 'restored').map((c) => c.iso3), ['UKR']); // not JAM (fallback), not IRN (not fetched that day)
    assert.deepEqual(files.info, { AFG: { be }, UKR: { dk: dkInfo(4, '2026-12-11') } });
    assert.deepEqual(files.parsed.indicators, [ind('AFG', 'be', 2, 'f'), ind('UKR', 'dk', 4)]); // restored rows carry no fetchedAt
  });

  it('refuses rows it does not expect instead of guessing', () => {
    assert.throws(() => correctDk('2026-12-12', tier({ UKR: { dk: dkInfo(4) } }, [ind('UKR', 'dk', 4)]), {}), /unexpected row/);
    assert.throws(() => correctNo('2026-12-16', tier({ SYR: { no: dkInfo(4) } }, [ind('SYR', 'no', 4)])), /unexpected row/);
  });

  it('Norway: Ukraine level 1 goes on the three bad days only', () => {
    const make = (): TierFiles => tier({ UKR: { be, no: dkInfo(1) } }, [ind('UKR', 'be', 2), ind('UKR', 'no', 1)]);
    const bad = make();
    assert.equal(correctNo('2026-12-15', bad).length, 1);
    assert.deepEqual(bad.info, { UKR: { be } });
    assert.deepEqual(bad.parsed.indicators, [ind('UKR', 'be', 2)]);
    const other = make();
    assert.deepEqual(correctNo('2026-12-14', other), []);
    assert.deepEqual(other, make());
  });
});

describe('correct-dk-no-history: history index', () => {
  const pillars = (v: number) => [{ name: 'conflict', score: v }, { name: 'crime', score: v }];
  const index = (): HistoryIndexShape => ({
    generatedAt: 'G',
    global: [{ date: '2026-12-11', score: 6 }, { date: '2026-12-12', score: 7 }, { date: '2026-12-19', score: 6 }],
    countries: {
      AAA: [{ date: '2026-12-11', score: 6 }, { date: '2026-12-12', score: 7 }, { date: '2026-12-19', score: 6 }],
      BBB: [{ date: '2026-12-12', score: null, dc: 0.1 }],
    },
    pillarHistory: {
      AAA: {
        conflict: [{ date: '2026-12-11', score: 0.6 }, { date: '2026-12-12', score: 0.7 }, { date: '2026-12-19', score: 0.6 }],
        crime: [{ date: '2026-12-12', score: 0.7 }],
      },
    },
  });
  const snapshot = {
    date: '2026-12-12',
    countries: [
      { iso3: 'AAA', score: 6.5, dataCompleteness: 1, pillars: pillars(0.65) },
      { iso3: 'BBB', score: null, dataCompleteness: 0.1, pillars: pillars(0.5) },
    ],
  } as never;

  it('replaces only the points of the snapshot date, keeps generatedAt and later days, and is idempotent', () => {
    const idx = index();
    const first = patchHistoryIndex(idx, [snapshot]);
    assert.deepEqual(first, { changed: 4, inserted: 0, removed: 0 });
    assert.deepEqual(idx.global[1], { date: '2026-12-12', score: 6.5 });
    assert.deepEqual(idx.countries.AAA[1], { date: '2026-12-12', score: 6.5 });
    assert.deepEqual(idx.countries.BBB, [{ date: '2026-12-12', score: null, dc: 0.1 }]);
    assert.deepEqual(idx.pillarHistory.AAA.conflict[1], { date: '2026-12-12', score: 0.65 });
    assert.equal(idx.pillarHistory.BBB, undefined, 'a grey day gets no pillar points');
    const dates = new Set(['2026-12-12']);
    assert.deepEqual(withoutDates(idx, dates), withoutDates(index(), dates));
    const text = JSON.stringify(idx);
    assert.deepEqual(patchHistoryIndex(idx, [snapshot]), { changed: 0, inserted: 0, removed: 0 });
    assert.equal(JSON.stringify(idx), text);
  });
});

describe('correct-dk-no-history: serialization', () => {
  it('matches utils/fs.ts writeJson: indented when small, compact when large, newline at the end', () => {
    assert.equal(serializeJson({ a: 1 }), '{\n  "a": 1\n}\n');
    const big = { a: 'x'.repeat(300_000) };
    assert.equal(serializeJson(big), JSON.stringify(big) + '\n');
  });
});
