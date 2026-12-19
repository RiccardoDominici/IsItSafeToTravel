// What the /news/ page shows, decided in one pure function so it can be tested on fixtures.
//
// WHY (2026-12-18 audit, point 5): the page read only index.json's rolling 30-day window
// (recentEvents). After a quiet month it was an indexable page holding one sentence. The day files
// (data/news/YYYY-MM-DD.json) keep every event ever published, so when the window is empty the
// page falls back to the most recent events on record, under a heading that says so and with each
// event's own date. Old events are never mixed into, or presented as, the current window.
//
// The homepage section keeps its own loader (news.ts loadLatestNews) and still hides on a quiet day.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NewsDayFile, NewsEvent } from '../pipeline/news/types';

export interface NewsDayGroup {
  date: string;
  events: NewsEvent[];
}

export interface NewsPageView {
  /** 'recent': events inside the rolling window. 'earlier': none there, older ones shown, labelled as such. 'none': nothing to show. */
  mode: 'recent' | 'earlier' | 'none';
  /** Newest day first; inside a day, highest priority first. */
  groups: NewsDayGroup[];
}

export interface NewsViewOptions {
  /**
   * Only events dated AFTER this day (YYYY-MM-DD) may be used as a fallback: the date of the latest
   * formula change. An older card prints a score and a band computed with a formula the site no
   * longer uses, next to today's numbers on every other page.
   */
  after?: string;
  /** iso3 codes the site has a page and a name for; an event naming any other code is dropped. */
  knownIso3?: ReadonlySet<string>;
  maxDays?: number;
  maxEvents?: number;
}

/** The fallback shows at most this many event days... */
export const FALLBACK_MAX_DAYS = 5;
/** ...and stops adding days once it holds this many events (a day is never cut in half). */
export const FALLBACK_MAX_EVENTS = 12;

const byPriority = (a: NewsEvent, b: NewsEvent): number => b.priority - a.priority || a.id.localeCompare(b.id);

function resolvable(e: NewsEvent, known: ReadonlySet<string> | undefined): boolean {
  if (!known) return true;
  const codes = [e.params.country, e.params.other].filter((c): c is string => typeof c === 'string');
  return codes.every((c) => known.has(c));
}

/**
 * `recent` is the rolling window as the page always showed it (news.ts loadNewsArchive). When it
 * holds events it is returned untouched. Otherwise the newest non-empty day files after
 * `options.after` are returned as 'earlier'.
 */
export function selectNewsView(
  recent: readonly NewsDayGroup[],
  dayFiles: readonly NewsDayGroup[],
  options: NewsViewOptions = {},
): NewsPageView {
  const live = recent.filter((g) => g.events.length > 0);
  if (live.length > 0) return { mode: 'recent', groups: live.map((g) => ({ date: g.date, events: [...g.events] })) };

  const { after, knownIso3, maxDays = FALLBACK_MAX_DAYS, maxEvents = FALLBACK_MAX_EVENTS } = options;
  const candidates = dayFiles
    .filter((g) => after === undefined || g.date > after)
    .map((g) => ({ date: g.date, events: g.events.filter((e) => resolvable(e, knownIso3)).sort(byPriority) }))
    .filter((g) => g.events.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  const groups: NewsDayGroup[] = [];
  let count = 0;
  for (const g of candidates) {
    if (groups.length >= maxDays || count >= maxEvents) break;
    groups.push(g);
    count += g.events.length;
  }
  return groups.length > 0 ? { mode: 'earlier', groups } : { mode: 'none', groups: [] };
}

const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;

/** Every committed day file with at least one event. Unreadable files are skipped: the page must still build. */
export function loadNewsDayFiles(dir = join(process.cwd(), 'data', 'news')): NewsDayGroup[] {
  if (!existsSync(dir)) return [];
  const groups: NewsDayGroup[] = [];
  for (const name of readdirSync(dir)) {
    if (!DAY_FILE.test(name)) continue;
    try {
      const file = JSON.parse(readFileSync(join(dir, name), 'utf-8')) as NewsDayFile;
      if (Array.isArray(file.events) && file.events.length > 0) {
        groups.push({ date: file.date ?? name.slice(0, 10), events: file.events });
      }
    } catch {
      // skip
    }
  }
  return groups;
}
