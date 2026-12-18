/**
 * Community-vs-data ranking eligibility (src/lib/community-vs-data.ts), shared by the page's
 * noindex rule and the sitemap filter: only active community readings of countries with an
 * official score rank, and the page is indexable from COMMUNITY_VS_DATA_MIN_RANKED up.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ScoredCountry, SentimentEntry } from '../../pipeline/types';
import {
  COMMUNITY_VS_DATA_MIN_RANKED,
  eligibleCommunityRankings,
  isCommunityVsDataIndexable,
} from '../community-vs-data';

const country = (iso3: string, score: number | null) => ({ iso3, score }) as unknown as ScoredCountry;
const vote = (iso3: string, status: 'active' | 'insufficient', perceived = 5) =>
  ({ iso3, status, perceived }) as unknown as SentimentEntry;

describe('eligibleCommunityRankings', () => {
  it('keeps only active readings of countries that have an official score, in input order', () => {
    const countries = [country('FRA', 7.5), country('XGR', null), country('ITA', 6.1)];
    const sentiment = [
      vote('ITA', 'active', 6.4),
      vote('XGR', 'active'), // grey place: no official number to compare against
      vote('FRA', 'insufficient'), // below the vote floor
      vote('FRA', 'active', 8),
      vote('NOP', 'active'), // not in today's snapshot
    ];
    const rows = eligibleCommunityRankings(countries, sentiment);
    assert.deepEqual(
      rows.map((r) => [r.entry.iso3, r.official, r.entry.perceived]),
      [
        ['ITA', 6.1, 6.4],
        ['FRA', 7.5, 8],
      ],
    );
  });

  it('returns nothing when there are no sentiment entries', () => {
    assert.deepEqual(eligibleCommunityRankings([country('FRA', 7.5)], []), []);
  });
});

describe('isCommunityVsDataIndexable', () => {
  it('is noindex below the threshold and indexable from it up', () => {
    assert.equal(COMMUNITY_VS_DATA_MIN_RANKED, 3);
    assert.equal(isCommunityVsDataIndexable(0), false);
    assert.equal(isCommunityVsDataIndexable(2), false);
    assert.equal(isCommunityVsDataIndexable(3), true);
    assert.equal(isCommunityVsDataIndexable(10), true);
  });
});
