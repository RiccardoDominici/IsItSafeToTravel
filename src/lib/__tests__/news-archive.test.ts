import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NewsEvent, NewsEventType } from '../../pipeline/news/types';
import { PRIORITY } from '../../pipeline/news/types';
import { selectNewsView, loadNewsDayFiles, FALLBACK_MAX_DAYS } from '../news-archive';

function ev(date: string, type: NewsEventType, country: string, other?: string): NewsEvent {
  return { id: `${date}:${type}:${country}`, date, type, priority: PRIORITY[type], params: { country, other } };
}
const day = (date: string, ...events: NewsEvent[]) => ({ date, events });

describe('selectNewsView', () => {
  const old = [
    day('2026-10-13', ev('2026-10-13', 'score_jump', 'FRA')),
    day('2026-10-18', ev('2026-10-18', 'severe_advisory', 'MLI')),
    day('2026-10-20', ev('2026-10-20', 'score_jump', 'USA'), ev('2026-10-20', 'severe_advisory', 'KEN')),
  ];

  it('returns the rolling window untouched when it holds events, never mixing in old days', () => {
    const recent = [day('2026-12-17', ev('2026-12-17', 'score_jump', 'ITA'))];
    const view = selectNewsView(recent, old);
    assert.equal(view.mode, 'recent');
    assert.deepEqual(view.groups.map((g) => g.date), ['2026-12-17']);
  });

  it('falls back to the newest days on record, newest first, priority order inside a day', () => {
    const view = selectNewsView([], old);
    assert.equal(view.mode, 'earlier');
    assert.deepEqual(view.groups.map((g) => g.date), ['2026-10-20', '2026-10-18', '2026-10-13']);
    assert.deepEqual(view.groups[0].events.map((e) => e.type), ['severe_advisory', 'score_jump']);
  });

  it('uses only days after the latest formula change', () => {
    const view = selectNewsView([], old, { after: '2026-10-17' });
    assert.deepEqual(view.groups.map((g) => g.date), ['2026-10-20', '2026-10-18']);
    assert.equal(selectNewsView([], old, { after: '2026-10-20' }).mode, 'none');
  });

  it('drops an event naming a code the site has no page for', () => {
    const files = [day('2026-11-01', ev('2026-11-01', 'score_jump', 'XXX'), ev('2026-11-01', 'rank_overtake', 'ITA', 'ZZZ'))];
    assert.equal(selectNewsView([], files, { knownIso3: new Set(['ITA']) }).mode, 'none');
    assert.equal(selectNewsView([], files, { knownIso3: new Set(['ITA', 'ZZZ']) }).groups[0].events.length, 1);
  });

  it('caps the fallback by days and by events without cutting a day', () => {
    const many = Array.from({ length: 9 }, (_, i) => day(`2026-11-0${i + 1}`, ev(`2026-11-0${i + 1}`, 'score_jump', 'ITA')));
    assert.equal(selectNewsView([], many).groups.length, FALLBACK_MAX_DAYS);
    const big = [
      day('2026-11-02', ev('2026-11-02', 'score_jump', 'A'), ev('2026-11-02', 'score_jump', 'B'), ev('2026-11-02', 'score_jump', 'C')),
      day('2026-11-01', ev('2026-11-01', 'score_jump', 'D')),
    ];
    const view = selectNewsView([], big, { maxEvents: 2 });
    assert.deepEqual(view.groups.map((g) => g.events.length), [3]);
  });

  it('says none when there is nothing at all', () => {
    assert.deepEqual(selectNewsView([], []), { mode: 'none', groups: [] });
    assert.equal(selectNewsView([day('2026-12-01')], []).mode, 'none');
  });
});

describe('loadNewsDayFiles', () => {
  it('reads day files with events, skipping the index, empty days and broken files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'news-'));
    writeFileSync(join(dir, 'index.json'), JSON.stringify({ recentEvents: [] }));
    writeFileSync(join(dir, '2026-11-01.json'), JSON.stringify({ date: '2026-11-01', generatedAt: '', events: [ev('2026-11-01', 'score_jump', 'ITA')] }));
    writeFileSync(join(dir, '2026-11-02.json'), JSON.stringify({ date: '2026-11-02', generatedAt: '', events: [] }));
    writeFileSync(join(dir, '2026-11-03.json'), '{broken');
    assert.deepEqual(loadNewsDayFiles(dir).map((g) => g.date), ['2026-11-01']);
    assert.deepEqual(loadNewsDayFiles(join(dir, 'missing')), []);
  });
});
