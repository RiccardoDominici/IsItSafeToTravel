/**
 * Advisory issuers that are known to deliver nothing, and why.
 *
 * The per-source floor (fetchers/source-floor.ts) reports an issuer with zero rows as
 * "COLLAPSED TO ZERO ... parser needs repair" on every run. For an issuer whose site refuses
 * automated requests that is not a parser fault and nobody can repair it from this side, and
 * eleven such lines a day bury the one that is new. An issuer listed here:
 *   - with 0 rows today: is reported in ONE line per tier as known unavailable, is not an
 *     error, and is never restored from a cache (the listing says its data is not current);
 *   - with rows today: goes through every ordinary check (coverage surge, floor, and the
 *     quarantine in advisory-quality/), and the run reports "listed as unavailable but
 *     returned N countries" until the entry is removed here.
 * An issuer NOT listed here is unaffected: its first day at zero is reported as before.
 * The fetchers of listed issuers keep running (one or a few requests each), which is how a
 * source that comes back is noticed.
 *
 * This project does not get around access controls: no headless browser, no browser
 * fingerprints, no rotating user agents or proxies, no challenge solving, no third-party
 * caches. A source behind a bot challenge stays here until the ministry offers a feed or
 * lifts the challenge.
 *
 * Not listed on purpose: kr and hr. Neither has ever produced a row (0404.go.kr answers 200 but
 * fills its alert table by script: the HTML has the header row only, 2026-12-19; the mvep.gov.hr
 * URL redirects to the homepage), their floors are 0, so they report nothing daily, and nobody has shown that they cannot be read.
 *
 * `since` is the day the state was last verified, not the day the source died.
 * `verifiedFrom` says where: 'ci' = the GitHub runner's log, 'local' = a direct request from
 * a residential network with the pipeline's own headers. The two networks differ (pt and in
 * answer 200 locally and 403 to GitHub's runners).
 */
export interface UnavailableIssuer {
  issuer: string;
  /** YYYY-MM-DD the state below was last verified. */
  since: string;
  verifiedFrom: 'ci' | 'local' | 'ci+local';
  reason: string;
}

export const UNAVAILABLE_ISSUERS: readonly UnavailableIssuer[] = [
  {
    issuer: 'fi',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason: 'um.fi answers 403 with a Cloudflare managed challenge (cf-mitigated: challenge) on every path, its RSS path included',
  },
  {
    issuer: 'no',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason: 'regjeringen.no answers 403 with a Cloudflare managed challenge on the travel-advice page and on its RSS index',
  },
  {
    issuer: 'sk',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason:
      'the open-data API opendata.mzv.sk accepts the connection and never answers (timeout at 20 s and 40 s; a Cloudflare 403 on its root); ' +
      'www.mzv.sk answers 403 with a Cloudflare managed challenge',
  },
  {
    issuer: 'ph',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason: 'dfa.gov.ph answers 403 with a Cloudflare managed challenge (cf-mitigated: challenge)',
  },
  {
    issuer: 'pt',
    since: '2026-12-19',
    verifiedFrom: 'ci',
    reason:
      'portaldascomunidades.mne.gov.pt answers 403 on all five hub pages to GitHub runners; the same requests get 200 from a residential network ' +
      '(199 country pages read on 2026-12-18), so the block is on the runner network, not on the parser',
  },
  {
    issuer: 'in',
    since: '2026-12-19',
    verifiedFrom: 'ci',
    reason: 'www.mea.gov.in answers 403 to GitHub runners and 200 to a residential network',
  },
  {
    issuer: 'cn',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason: 'cs.mfa.gov.cn has no DNS record from public resolvers (in CI it redirected to an error page); no replacement official list found yet',
  },
  {
    issuer: 'ro',
    since: '2026-12-19',
    verifiedFrom: 'ci+local',
    reason: 'www.mae.ro answers 503 with a "Verifying your browser..." script challenge',
  },
];

/** The entry for `issuer`, or undefined when the issuer is expected to deliver. */
export function unavailableIssuer(
  issuer: string,
  list: readonly UnavailableIssuer[] = UNAVAILABLE_ISSUERS,
): UnavailableIssuer | undefined {
  return list.find((x) => x.issuer === issuer);
}
