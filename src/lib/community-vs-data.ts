/**
 * Ranking eligibility for /community-vs-data/, shared by CommunityVsDataPage.astro (the page
 * and its noindex rule) and astro.config.mjs (the sitemap filter). Pure: takes the loaded
 * snapshot and sentiment entries, so astro.config can import it without the Astro runtime.
 *
 * A country ranks only when its community reading is active (>= 30 votes from >= 3 origins,
 * SPEC §5) AND it has an official score (a grey place has none to compare against).
 */
import type { ScoredCountry, SentimentEntry } from '../pipeline/types';

/** Thin-page guard: fewer ranked countries than this and the page is noindex and kept out of the sitemap. */
export const COMMUNITY_VS_DATA_MIN_RANKED = 3;

export interface CommunityRanking {
  entry: SentimentEntry;
  country: ScoredCountry;
  /** The country's official score from the live snapshot (never copied from the sentiment file). */
  official: number;
}

/** Sentiment entries that rank, in input order, each paired with its live country and official score. */
export function eligibleCommunityRankings(countries: ScoredCountry[], sentiment: SentimentEntry[]): CommunityRanking[] {
  const countryByIso3 = new Map(countries.map((c) => [c.iso3, c]));
  const rankings: CommunityRanking[] = [];
  for (const entry of sentiment) {
    if (entry.status !== 'active') continue;
    const country = countryByIso3.get(entry.iso3);
    if (!country || typeof country.score !== 'number') continue;
    rankings.push({ entry, country, official: country.score });
  }
  return rankings;
}

/** True when a ranking of this size is worth indexing. */
export function isCommunityVsDataIndexable(rankedCount: number): boolean {
  return rankedCount >= COMMUNITY_VS_DATA_MIN_RANKED;
}
