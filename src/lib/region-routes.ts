// Region -> key of its localized URL segment in i18n/ui.ts `routes` (the Region enum says
// middle_east, the route key middle-east). One place, for the regions hub and the region pages.
import type { Lang } from '../i18n/ui';
import { routes } from '../i18n/ui';
import type { Region } from './regions';

const ROUTE_KEY: Record<Region, string> = {
  europe: 'europe',
  asia: 'asia',
  africa: 'africa',
  americas: 'americas',
  oceania: 'oceania',
  middle_east: 'middle-east',
};

/** Site-relative URL of a region page: "/de/regionen/naher-osten/". */
export function regionPath(lang: Lang, region: Region): string {
  const r = routes[lang] as Record<string, string>;
  return `/${lang}/${r.regions}/${r[ROUTE_KEY[region]]}/`;
}

/** Site-relative URL of the regions hub. */
export function regionsHubPath(lang: Lang): string {
  return `/${lang}/${(routes[lang] as Record<string, string>).regions}/`;
}
