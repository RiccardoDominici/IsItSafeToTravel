// Copy of the statistics sections of the global-safety page. Figures are placeholders filled from
// lib/region-stats.ts: {scored} places with an official score (the population of the global mean,
// snapshot.globalScore), {partial} places without one, {places} everything covered.
// The meta description replaces ui.ts `global.page_description`, which called the score the mean
// "of all 248 country scores": the mean covers only the places that have an official score.
import type { Lang } from './ui';

export interface GlobalSafetyCopy {
  description: string;
  /** Under the hero figure. */
  population: string;
  /** Used instead of `population` when every place is scored. */
  populationAll: string;
  distributionTitle: string;
  distributionIntro: string;
  regionsTitle: string;
  regionsIntro: string;
  pillarsTitle: string;
  pillarsIntro: string;
  readTitle: string;
  readText: string;
}

export const globalSafetyCopy: Record<Lang, GlobalSafetyCopy> = {
  en: {
    description:
      'The global safety score is the mean of the official scores of {scored} countries and territories: trend chart, score bands, regional and risk-area averages.',
    population:
      'Mean of the official scores of {scored} countries and territories. Another {partial} of the {places} places we cover have partial data and are not included.',
    populationAll: 'Mean of the official scores of all {scored} countries and territories we cover.',
    distributionTitle: 'How the scores are distributed',
    distributionIntro: 'The mean hides a wide spread. This is where the {scored} scored places stand today.',
    regionsTitle: 'Average by region',
    regionsIntro: 'The mean of the scored places in each region. Each name opens the regional ranking.',
    pillarsTitle: 'World average of the five risk areas',
    pillarsIntro: 'Average of each risk area across the scored places, from 0 to 10 (higher is safer).',
    readTitle: 'How to read this number',
    readText:
      'The global score is an unweighted mean: every scored country or territory counts once, whatever its population or its number of visitors. It is a benchmark to set a single score against, not a measure of how safe the average trip is. It can also move when a place gains or loses its official score, without anything changing on the ground.',
  },
  it: {
    description:
      'Il punteggio di sicurezza globale è la media dei punteggi ufficiali di {scored} paesi e territori: andamento storico, fasce, medie per regione e area di rischio.',
    population:
      'Media dei punteggi ufficiali di {scored} paesi e territori. Altre {partial} delle {places} destinazioni che copriamo hanno dati parziali e non sono incluse.',
    populationAll: 'Media dei punteggi ufficiali di tutti i {scored} paesi e territori che copriamo.',
    distributionTitle: 'Come si distribuiscono i punteggi',
    distributionIntro: 'La media nasconde differenze ampie. Ecco dove si collocano oggi le {scored} destinazioni con punteggio.',
    regionsTitle: 'Media per regione',
    regionsIntro: 'La media delle destinazioni con punteggio di ciascuna regione. Ogni nome apre la classifica regionale.',
    pillarsTitle: 'Media mondiale delle cinque aree di rischio',
    pillarsIntro: 'Media di ciascuna area di rischio tra le destinazioni con punteggio, da 0 a 10 (più alto significa più sicuro).',
    readTitle: 'Come leggere questo numero',
    readText:
      'Il punteggio globale è una media non ponderata: ogni paese o territorio con punteggio conta una volta, qualunque sia la sua popolazione o il numero di visitatori. È un termine di paragone per un singolo punteggio, non una misura di quanto sia sicuro il viaggio medio. Può anche muoversi quando una destinazione ottiene o perde il punteggio ufficiale, senza che sul posto sia cambiato nulla.',
  },
  es: {
    description:
      'La puntuación de seguridad global es la media de las puntuaciones oficiales de {scored} países y territorios: tendencia, categorías y medias por región.',
    population:
      'Media de las puntuaciones oficiales de {scored} países y territorios. Otros {partial} de los {places} destinos que cubrimos tienen datos parciales y no se incluyen.',
    populationAll: 'Media de las puntuaciones oficiales de los {scored} países y territorios que cubrimos.',
    distributionTitle: 'Cómo se reparten las puntuaciones',
    distributionIntro: 'La media esconde diferencias amplias. Así se sitúan hoy los {scored} destinos con puntuación.',
    regionsTitle: 'Media por región',
    regionsIntro: 'La media de los destinos con puntuación de cada región. Cada nombre abre la clasificación regional.',
    pillarsTitle: 'Media mundial de las cinco áreas de riesgo',
    pillarsIntro: 'Media de cada área de riesgo entre los destinos con puntuación, de 0 a 10 (más alto significa más seguro).',
    readTitle: 'Cómo leer esta cifra',
    readText:
      'La puntuación global es una media no ponderada: cada país o territorio con puntuación cuenta una vez, sea cual sea su población o su número de visitantes. Es una referencia con la que comparar una puntuación concreta, no una medida de lo seguro que es el viaje medio. También puede moverse cuando un destino obtiene o pierde su puntuación oficial, sin que nada haya cambiado sobre el terreno.',
  },
  fr: {
    description:
      'Le score de sécurité mondial est la moyenne des scores officiels de {scored} pays et territoires : tendance, catégories, moyennes par région et domaine de risque.',
    population:
      'Moyenne des scores officiels de {scored} pays et territoires. {partial} autres des {places} destinations que nous couvrons ont des données partielles et ne sont pas incluses.',
    populationAll: 'Moyenne des scores officiels des {scored} pays et territoires que nous couvrons.',
    distributionTitle: 'Comment les scores se répartissent',
    distributionIntro: 'La moyenne masque de grands écarts. Voici où se situent aujourd’hui les {scored} destinations notées.',
    regionsTitle: 'Moyenne par région',
    regionsIntro: 'La moyenne des destinations notées de chaque région. Chaque nom ouvre le classement régional.',
    pillarsTitle: 'Moyenne mondiale des cinq domaines de risque',
    pillarsIntro: 'Moyenne de chaque domaine de risque parmi les destinations notées, de 0 à 10 (plus le chiffre est élevé, plus c’est sûr).',
    readTitle: 'Comment lire ce chiffre',
    readText:
      'Le score mondial est une moyenne non pondérée : chaque pays ou territoire noté compte une fois, quels que soient sa population ou son nombre de visiteurs. C’est un point de repère auquel comparer un score donné, pas une mesure de la sécurité du voyage moyen. Il peut aussi bouger lorsqu’une destination obtient ou perd son score officiel, sans que rien n’ait changé sur place.',
  },
  pt: {
    description:
      'A pontuação de segurança global é a média das pontuações oficiais de {scored} países e territórios: tendência, faixas, médias por região e área de risco.',
    population:
      'Média das pontuações oficiais de {scored} países e territórios. Outros {partial} dos {places} destinos que cobrimos têm dados parciais e não entram na conta.',
    populationAll: 'Média das pontuações oficiais de todos os {scored} países e territórios que cobrimos.',
    distributionTitle: 'Como as pontuações se distribuem',
    distributionIntro: 'A média esconde diferenças grandes. Veja onde estão hoje os {scored} destinos com pontuação.',
    regionsTitle: 'Média por região',
    regionsIntro: 'A média dos destinos com pontuação de cada região. Cada nome abre o ranking regional.',
    pillarsTitle: 'Média mundial das cinco áreas de risco',
    pillarsIntro: 'Média de cada área de risco entre os destinos com pontuação, de 0 a 10 (quanto mais alto, mais seguro).',
    readTitle: 'Como ler este número',
    readText:
      'A pontuação global é uma média não ponderada: cada país ou território com pontuação conta uma vez, seja qual for a sua população ou o número de visitantes. É uma referência para comparar uma pontuação específica, não uma medida de quão segura é a viagem média. Ela também pode mudar quando um destino ganha ou perde a pontuação oficial, sem que nada tenha mudado no local.',
  },
  zh: {
    description: '全球安全评分是 {scored} 个国家和地区官方评分的平均值：历史趋势、评分等级分布、各地区与各风险领域的平均分，每日更新。',
    population: '{scored} 个国家和地区官方评分的平均值。在我们覆盖的 {places} 个目的地中，另有 {partial} 个数据不完整，未计入其中。',
    populationAll: '我们覆盖的全部 {scored} 个国家和地区官方评分的平均值。',
    distributionTitle: '评分的分布情况',
    distributionIntro: '平均值掩盖了很大的差异。以下是 {scored} 个有评分的目的地目前所处的位置。',
    regionsTitle: '各地区平均分',
    regionsIntro: '各地区有评分目的地的平均值。点击地区名称可查看该地区的排名。',
    pillarsTitle: '五个风险领域的全球平均值',
    pillarsIntro: '各风险领域在有评分目的地中的平均值，范围为 0 到 10（数值越高越安全）。',
    readTitle: '如何解读这个数字',
    readText:
      '全球评分是未加权的平均值：无论人口多少或游客多少，每个有评分的国家或地区都只计一次。它是用来对照单个评分的基准，而不是衡量一次普通旅行有多安全的指标。当某个目的地获得或失去官方评分时，即使当地情况没有任何变化，这个数字也可能变动。',
  },
  de: {
    description:
      'Der globale Sicherheitswert ist der Mittelwert der offiziellen Bewertungen von {scored} Ländern und Gebieten: Verlauf, Stufen, Durchschnitte je Region.',
    population:
      'Mittelwert der offiziellen Bewertungen von {scored} Ländern und Gebieten. Bei weiteren {partial} der {places} erfassten Reiseziele ist die Datenlage unvollständig; sie fließen nicht ein.',
    populationAll: 'Mittelwert der offiziellen Bewertungen aller {scored} Länder und Gebiete, die wir erfassen.',
    distributionTitle: 'Wie sich die Bewertungen verteilen',
    distributionIntro: 'Der Mittelwert verdeckt große Unterschiede. So verteilen sich die {scored} bewerteten Reiseziele heute.',
    regionsTitle: 'Durchschnitt nach Region',
    regionsIntro: 'Der Mittelwert der bewerteten Reiseziele jeder Region. Jeder Name führt zur regionalen Rangliste.',
    pillarsTitle: 'Weltweiter Durchschnitt der fünf Risikobereiche',
    pillarsIntro: 'Durchschnitt jedes Risikobereichs über die bewerteten Reiseziele, von 0 bis 10 (höher bedeutet sicherer).',
    readTitle: 'So lesen Sie diese Zahl',
    readText:
      'Der globale Wert ist ein ungewichteter Mittelwert: Jedes bewertete Land oder Gebiet zählt einmal, unabhängig von seiner Bevölkerung oder seiner Besucherzahl. Er ist ein Vergleichsmaßstab für eine einzelne Bewertung, kein Maß dafür, wie sicher die durchschnittliche Reise ist. Er kann sich auch bewegen, wenn ein Reiseziel seine offizielle Bewertung erhält oder verliert, ohne dass sich vor Ort etwas geändert hat.',
  },
};
