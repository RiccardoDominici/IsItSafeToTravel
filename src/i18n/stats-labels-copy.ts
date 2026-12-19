// Labels shared by the pages that print figures from lib/region-stats.ts: the regions hub, the six
// region pages, the global-safety page and the compare page. Region names live here in the two
// forms the copy needs: the bare name (table cells, links) and the locative phrase ("in the
// Americas", "au Moyen-Orient", "im Nahen Osten"), so no template has to inflect a name.
// The "Partial data" label is community-copy.ts `partialDataTitle`, the one the country pages show.
import type { Lang } from './ui';
import type { Region } from '../lib/regions';

export interface StatsLabels {
  regionName: Record<Region, string>;
  /** "{scored} places {regionIn} have a score". */
  regionIn: Record<Region, string>;
  /** Stat tiles. */
  places: string;
  scored: string;
  average: string;
  median: string;
  range: string;
  highest: string;
  lowest: string;
  /** Table headers. */
  region: string;
  band: string;
  scoreColumn: string;
  placesColumn: string;
  share: string;
  pillar: string;
  world: string;
  safest: string;
  leastSafe: string;
}

export const statsLabels: Record<Lang, StatsLabels> = {
  en: {
    regionName: { europe: 'Europe', asia: 'Asia', africa: 'Africa', americas: 'Americas', oceania: 'Oceania', middle_east: 'Middle East' },
    regionIn: { europe: 'in Europe', asia: 'in Asia', africa: 'in Africa', americas: 'in the Americas', oceania: 'in Oceania', middle_east: 'in the Middle East' },
    places: 'Places covered',
    scored: 'With an official score',
    average: 'Average score',
    median: 'Median score',
    range: 'Lowest to highest',
    highest: 'Highest score',
    lowest: 'Lowest score',
    region: 'Region',
    band: 'Band',
    scoreColumn: 'Score',
    placesColumn: 'Places',
    share: 'Share',
    pillar: 'Risk area',
    world: 'World',
    safest: 'Safest',
    leastSafe: 'Least safe',
  },
  it: {
    regionName: { europe: 'Europa', asia: 'Asia', africa: 'Africa', americas: 'Americhe', oceania: 'Oceania', middle_east: 'Medio Oriente' },
    regionIn: { europe: 'in Europa', asia: 'in Asia', africa: 'in Africa', americas: 'nelle Americhe', oceania: 'in Oceania', middle_east: 'in Medio Oriente' },
    places: 'Destinazioni coperte',
    scored: 'Con punteggio ufficiale',
    average: 'Punteggio medio',
    median: 'Punteggio mediano',
    range: 'Dal più basso al più alto',
    highest: 'Punteggio più alto',
    lowest: 'Punteggio più basso',
    region: 'Regione',
    band: 'Fascia',
    scoreColumn: 'Punteggio',
    placesColumn: 'Destinazioni',
    share: 'Quota',
    pillar: 'Area di rischio',
    world: 'Mondo',
    safest: 'Più sicuro',
    leastSafe: 'Meno sicuro',
  },
  es: {
    regionName: { europe: 'Europa', asia: 'Asia', africa: 'África', americas: 'Américas', oceania: 'Oceanía', middle_east: 'Oriente Medio' },
    regionIn: { europe: 'en Europa', asia: 'en Asia', africa: 'en África', americas: 'en las Américas', oceania: 'en Oceanía', middle_east: 'en Oriente Medio' },
    places: 'Destinos cubiertos',
    scored: 'Con puntuación oficial',
    average: 'Puntuación media',
    median: 'Puntuación mediana',
    range: 'De la más baja a la más alta',
    highest: 'Puntuación más alta',
    lowest: 'Puntuación más baja',
    region: 'Región',
    band: 'Categoría',
    scoreColumn: 'Puntuación',
    placesColumn: 'Destinos',
    share: 'Proporción',
    pillar: 'Área de riesgo',
    world: 'Mundo',
    safest: 'Más seguro',
    leastSafe: 'Menos seguro',
  },
  fr: {
    regionName: { europe: 'Europe', asia: 'Asie', africa: 'Afrique', americas: 'Amériques', oceania: 'Océanie', middle_east: 'Moyen-Orient' },
    regionIn: { europe: 'en Europe', asia: 'en Asie', africa: 'en Afrique', americas: 'dans les Amériques', oceania: 'en Océanie', middle_east: 'au Moyen-Orient' },
    places: 'Destinations couvertes',
    scored: 'Avec un score officiel',
    average: 'Score moyen',
    median: 'Score médian',
    range: 'Du plus bas au plus élevé',
    highest: 'Score le plus élevé',
    lowest: 'Score le plus bas',
    region: 'Région',
    band: 'Catégorie',
    scoreColumn: 'Score',
    placesColumn: 'Destinations',
    share: 'Part',
    pillar: 'Domaine de risque',
    world: 'Monde',
    safest: 'Le plus sûr',
    leastSafe: 'Le moins sûr',
  },
  pt: {
    regionName: { europe: 'Europa', asia: 'Ásia', africa: 'África', americas: 'Américas', oceania: 'Oceania', middle_east: 'Oriente Médio' },
    regionIn: { europe: 'na Europa', asia: 'na Ásia', africa: 'na África', americas: 'nas Américas', oceania: 'na Oceania', middle_east: 'no Oriente Médio' },
    places: 'Destinos cobertos',
    scored: 'Com pontuação oficial',
    average: 'Pontuação média',
    median: 'Pontuação mediana',
    range: 'Da mais baixa à mais alta',
    highest: 'Pontuação mais alta',
    lowest: 'Pontuação mais baixa',
    region: 'Região',
    band: 'Faixa',
    scoreColumn: 'Pontuação',
    placesColumn: 'Destinos',
    share: 'Proporção',
    pillar: 'Área de risco',
    world: 'Mundo',
    safest: 'Mais seguro',
    leastSafe: 'Menos seguro',
  },
  zh: {
    regionName: { europe: '欧洲', asia: '亚洲', africa: '非洲', americas: '美洲', oceania: '大洋洲', middle_east: '中东' },
    regionIn: { europe: '欧洲', asia: '亚洲', africa: '非洲', americas: '美洲', oceania: '大洋洲', middle_east: '中东' },
    places: '覆盖的目的地',
    scored: '有官方评分',
    average: '平均评分',
    median: '评分中位数',
    range: '最低至最高',
    highest: '最高评分',
    lowest: '最低评分',
    region: '地区',
    band: '等级',
    scoreColumn: '评分',
    placesColumn: '目的地数量',
    share: '占比',
    pillar: '风险领域',
    world: '全球',
    safest: '最安全',
    leastSafe: '最不安全',
  },
  de: {
    regionName: { europe: 'Europa', asia: 'Asien', africa: 'Afrika', americas: 'Amerika', oceania: 'Ozeanien', middle_east: 'Naher Osten' },
    regionIn: { europe: 'in Europa', asia: 'in Asien', africa: 'in Afrika', americas: 'in Amerika', oceania: 'in Ozeanien', middle_east: 'im Nahen Osten' },
    places: 'Erfasste Reiseziele',
    scored: 'Mit offizieller Bewertung',
    average: 'Durchschnittliche Bewertung',
    median: 'Median der Bewertungen',
    range: 'Niedrigste bis höchste',
    highest: 'Höchste Bewertung',
    lowest: 'Niedrigste Bewertung',
    region: 'Region',
    band: 'Stufe',
    scoreColumn: 'Bewertung',
    placesColumn: 'Reiseziele',
    share: 'Anteil',
    pillar: 'Risikobereich',
    world: 'Welt',
    safest: 'Am sichersten',
    leastSafe: 'Am wenigsten sicher',
  },
};

/** "42" in the page language's digits and grouping is the caller's job (display-number.ts); this only fills {name} slots. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** Picks the singular or the plural template of a [one, many] pair. */
export function plural(pair: readonly [string, string], n: number): string {
  return n === 1 ? pair[0] : pair[1];
}
