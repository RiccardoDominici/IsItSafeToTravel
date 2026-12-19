// Copy of the regions hub (/regions/) and of the six region pages. Every figure is a placeholder
// filled from lib/region-stats.ts; nothing here states a number. Country names never sit inside a
// sentence (they are list items and table cells), so no template has to inflect one; region names
// come from stats-labels-copy.ts in the form each sentence needs ({regionIn}).
//
// Placeholders: {places} every place covered, {scored} those with an official score, {partial}
// those without, {n} the count the sentence is about, {mean} / {worldMean} / {value} formatted
// scores, {pillar} a pillar label, {regionIn} the locative phrase.
// The partial-data sentences restate the methodology's rule ("fewer than four sources, or none that
// measures crime") with the number spelled out: validate-seo.ts reads "<digits> sources" as a
// site-wide source-count claim.
import type { Lang } from './ui';

type Pair = readonly [one: string, many: string];

export interface RegionPagesCopy {
  hub: {
    title: string;
    description: string;
    intro: string;
    cardScored: string;
    cardPartial: string;
    compareTitle: string;
    compareNote: string;
    unassignedNote: Pair;
    readTitle: string;
    readText: string;
    relatedTitle: string;
  };
  page: {
    description: string;
    intro: string;
    /** Used instead of `intro` when every place of the region is scored. */
    introAll: string;
    numbersTitle: string;
    bandsLabel: string;
    highlightsTitle: string;
    pillarsTitle: string;
    pillarsIntro: string;
    weakest: string;
    thisRegion: string;
    advisedText: Pair;
    rankingTitle: string;
    partialTitle: string;
    partialText: Pair;
    partialLink: string;
    otherRegionsTitle: string;
  };
  /** Shared by the hub and the region pages. */
  advisedTitle: string;
  advisedIntro: string;
  methodologyLink: string;
}

export const regionPagesCopy: Record<Lang, RegionPagesCopy> = {
  en: {
    hub: {
      title: 'Travel Safety by Region (2026)',
      description:
        '{scored} countries and territories with an official safety score in six world regions: averages, ranges, the safest and least safe places. Updated daily.',
      intro:
        'We cover {places} countries and territories: {scored} have an official safety score and {partial} have partial data. Each region page lists its scored places from the safest to the least safe, recalculated daily.',
      cardScored: '{n} with a score',
      cardPartial: '{n} with partial data',
      compareTitle: 'The six regions compared',
      compareNote: 'Averages, medians and ranges cover only the places with an official score.',
      unassignedNote: [
        'One remote territory without a score belongs to none of the six regions.',
        '{n} remote territories without a score, such as Antarctica, belong to none of the six regions.',
      ],
      readTitle: 'How to read the regional averages',
      readText:
        'A regional average is the plain mean of the scored places in the region: every country counts once, whatever its size or its number of visitors. It describes the region as a whole and says little about a single destination, which is why the table also gives the lowest and the highest score. Each country page has its own score, risk areas and government advisories.',
      relatedTitle: 'Related pages',
    },
    page: {
      description:
        '{scored} of {places} places {regionIn} have an official safety score: ranking, average, range, risk areas and government advisories. Updated daily.',
      intro:
        '{scored} of the {places} countries and territories we cover {regionIn} have an official safety score. They are ranked below from the safest to the least safe. Their average is {mean} out of 10, against a world average of {worldMean}.',
      introAll:
        'All {places} countries and territories we cover {regionIn} have an official safety score. They are ranked below from the safest to the least safe. Their average is {mean} out of 10, against a world average of {worldMean}.',
      numbersTitle: 'The region in numbers',
      bandsLabel: 'Places per band',
      highlightsTitle: 'Highest and lowest scores',
      pillarsTitle: 'Risk areas compared with the world',
      pillarsIntro: 'Average of each of the five risk areas across the scored places, from 0 to 10 (higher is safer).',
      weakest: 'On average, the lowest of the five {regionIn} is {pillar}, at {value} out of 10.',
      thisRegion: 'This region',
      advisedText: [
        'For one place {regionIn}, at least half of the governments that publish a travel advisory are at their highest level, “do not travel”.',
        'For {n} places {regionIn}, at least half of the governments that publish a travel advisory are at their highest level, “do not travel”.',
      ],
      rankingTitle: 'Ranking by safety score',
      partialTitle: 'Places with partial data',
      partialText: [
        'One place {regionIn} does not have enough independent data for an official score (fewer than four sources, or none that measures crime). It carries no number and is not ranked; its page shows what is available.',
        '{n} places {regionIn} do not have enough independent data for an official score (fewer than four sources, or none that measures crime). They carry no number and are not ranked; each page shows what is available.',
      ],
      partialLink: 'Why some places have no score',
      otherRegionsTitle: 'Other regions',
    },
    advisedTitle: 'Where most governments advise against travel',
    advisedIntro:
      'Places where at least half of the governments that publish a travel advisory are at their highest level, “do not travel”, counted by region:',
    methodologyLink: 'How the scores are calculated',
  },
  it: {
    hub: {
      title: 'Sicurezza di viaggio per regione (2026)',
      description:
        '{scored} paesi e territori con punteggio di sicurezza ufficiale in sei regioni del mondo: medie, intervalli, destinazioni più e meno sicure. Aggiornato ogni giorno.',
      intro:
        'Copriamo {places} paesi e territori: {scored} hanno un punteggio di sicurezza ufficiale e {partial} hanno dati parziali. La pagina di ogni regione elenca le destinazioni con punteggio dalla più sicura alla meno sicura, con ricalcolo quotidiano.',
      cardScored: '{n} con punteggio',
      cardPartial: '{n} con dati parziali',
      compareTitle: 'Le sei regioni a confronto',
      compareNote: 'Medie, mediane e intervalli riguardano solo le destinazioni con punteggio ufficiale.',
      unassignedNote: [
        'Un territorio remoto senza punteggio non appartiene a nessuna delle sei regioni.',
        '{n} territori remoti senza punteggio, come l’Antartide, non appartengono a nessuna delle sei regioni.',
      ],
      readTitle: 'Come leggere le medie regionali',
      readText:
        'La media di una regione è la media semplice delle sue destinazioni con punteggio: ogni paese conta una volta, qualunque sia la sua dimensione o il numero di visitatori. Descrive la regione nel suo insieme e dice poco su una singola destinazione: per questo la tabella riporta anche il punteggio più basso e quello più alto. La pagina di ogni paese ha il proprio punteggio, le aree di rischio e gli avvisi governativi.',
      relatedTitle: 'Pagine correlate',
    },
    page: {
      description:
        '{scored} destinazioni su {places} {regionIn} hanno un punteggio di sicurezza ufficiale: classifica, media, intervallo, aree di rischio e avvisi governativi.',
      intro:
        '{scored} dei {places} paesi e territori che copriamo {regionIn} hanno un punteggio di sicurezza ufficiale. Sono in classifica qui sotto, dal più sicuro al meno sicuro. La loro media è {mean} su 10, contro una media mondiale di {worldMean}.',
      introAll:
        'Tutti i {places} paesi e territori che copriamo {regionIn} hanno un punteggio di sicurezza ufficiale. Sono in classifica qui sotto, dal più sicuro al meno sicuro. La loro media è {mean} su 10, contro una media mondiale di {worldMean}.',
      numbersTitle: 'La regione in cifre',
      bandsLabel: 'Destinazioni per fascia',
      highlightsTitle: 'Punteggi più alti e più bassi',
      pillarsTitle: 'Aree di rischio a confronto con il mondo',
      pillarsIntro: 'Media di ciascuna delle cinque aree di rischio tra le destinazioni con punteggio, da 0 a 10 (più alto significa più sicuro).',
      weakest: 'In media, la più bassa delle cinque {regionIn} è {pillar}, con {value} su 10.',
      thisRegion: 'Questa regione',
      advisedText: [
        'Per una destinazione {regionIn}, almeno metà dei governi che pubblicano un avviso di viaggio è al livello più alto, «non viaggiare».',
        'Per {n} destinazioni {regionIn}, almeno metà dei governi che pubblicano un avviso di viaggio è al livello più alto, «non viaggiare».',
      ],
      rankingTitle: 'Classifica per punteggio di sicurezza',
      partialTitle: 'Destinazioni con dati parziali',
      partialText: [
        'Una destinazione {regionIn} non ha abbastanza dati indipendenti per un punteggio ufficiale (meno di quattro fonti, oppure nessuna che misuri la criminalità). Non ha un numero e non è in classifica; la sua pagina mostra i dati disponibili.',
        '{n} destinazioni {regionIn} non hanno abbastanza dati indipendenti per un punteggio ufficiale (meno di quattro fonti, oppure nessuna che misuri la criminalità). Non hanno un numero e non sono in classifica; ogni pagina mostra i dati disponibili.',
      ],
      partialLink: 'Perché alcune destinazioni non hanno un punteggio',
      otherRegionsTitle: 'Altre regioni',
    },
    advisedTitle: 'Dove la maggior parte dei governi sconsiglia di andare',
    advisedIntro:
      'Destinazioni per cui almeno metà dei governi che pubblicano un avviso di viaggio è al livello più alto, «non viaggiare», contate per regione:',
    methodologyLink: 'Come vengono calcolati i punteggi',
  },
  es: {
    hub: {
      title: 'Seguridad de viaje por región (2026)',
      description:
        '{scored} países y territorios con puntuación de seguridad oficial en seis regiones del mundo: medias, rangos, destinos más y menos seguros. Actualizado a diario.',
      intro:
        'Cubrimos {places} países y territorios: {scored} tienen una puntuación de seguridad oficial y {partial} tienen datos parciales. La página de cada región ordena sus destinos con puntuación del más seguro al menos seguro, con recálculo diario.',
      cardScored: '{n} con puntuación',
      cardPartial: '{n} con datos parciales',
      compareTitle: 'Las seis regiones comparadas',
      compareNote: 'Las medias, medianas y rangos solo incluyen los destinos con puntuación oficial.',
      unassignedNote: [
        'Un territorio remoto sin puntuación no pertenece a ninguna de las seis regiones.',
        '{n} territorios remotos sin puntuación, como la Antártida, no pertenecen a ninguna de las seis regiones.',
      ],
      readTitle: 'Cómo leer las medias regionales',
      readText:
        'La media de una región es la media simple de sus destinos con puntuación: cada país cuenta una vez, sea cual sea su tamaño o su número de visitantes. Describe la región en conjunto y dice poco sobre un destino concreto; por eso la tabla muestra también la puntuación más baja y la más alta. La página de cada país tiene su propia puntuación, sus áreas de riesgo y sus avisos gubernamentales.',
      relatedTitle: 'Páginas relacionadas',
    },
    page: {
      description:
        '{scored} de {places} destinos {regionIn} tienen una puntuación de seguridad oficial: clasificación, media, rango, áreas de riesgo y avisos gubernamentales.',
      intro:
        '{scored} de los {places} países y territorios que cubrimos {regionIn} tienen una puntuación de seguridad oficial. Aparecen clasificados abajo, del más seguro al menos seguro. Su media es {mean} sobre 10, frente a una media mundial de {worldMean}.',
      introAll:
        'Los {places} países y territorios que cubrimos {regionIn} tienen todos una puntuación de seguridad oficial. Aparecen clasificados abajo, del más seguro al menos seguro. Su media es {mean} sobre 10, frente a una media mundial de {worldMean}.',
      numbersTitle: 'La región en cifras',
      bandsLabel: 'Destinos por categoría',
      highlightsTitle: 'Puntuaciones más altas y más bajas',
      pillarsTitle: 'Áreas de riesgo frente al mundo',
      pillarsIntro: 'Media de cada una de las cinco áreas de riesgo entre los destinos con puntuación, de 0 a 10 (más alto significa más seguro).',
      weakest: 'De media, la más baja de las cinco {regionIn} es {pillar}, con {value} sobre 10.',
      thisRegion: 'Esta región',
      advisedText: [
        'Para un destino {regionIn}, al menos la mitad de los gobiernos que publican un aviso de viaje está en el nivel más alto, «no viajar».',
        'Para {n} destinos {regionIn}, al menos la mitad de los gobiernos que publican un aviso de viaje está en el nivel más alto, «no viajar».',
      ],
      rankingTitle: 'Clasificación por puntuación de seguridad',
      partialTitle: 'Destinos con datos parciales',
      partialText: [
        'Un destino {regionIn} no tiene suficientes datos independientes para una puntuación oficial (menos de cuatro fuentes, o ninguna que mida la delincuencia). No lleva número ni figura en la clasificación; su página muestra los datos disponibles.',
        '{n} destinos {regionIn} no tienen suficientes datos independientes para una puntuación oficial (menos de cuatro fuentes, o ninguna que mida la delincuencia). No llevan número ni figuran en la clasificación; cada página muestra los datos disponibles.',
      ],
      partialLink: 'Por qué algunos destinos no tienen puntuación',
      otherRegionsTitle: 'Otras regiones',
    },
    advisedTitle: 'Dónde la mayoría de los gobiernos desaconseja viajar',
    advisedIntro:
      'Destinos para los que al menos la mitad de los gobiernos que publican un aviso de viaje está en el nivel más alto, «no viajar», contados por región:',
    methodologyLink: 'Cómo se calculan las puntuaciones',
  },
  fr: {
    hub: {
      title: 'Sécurité de voyage par région (2026)',
      description:
        '{scored} pays et territoires dotés d’un score de sécurité officiel dans six régions du monde : moyennes, écarts, destinations les plus et les moins sûres.',
      intro:
        'Nous couvrons {places} pays et territoires : {scored} ont un score de sécurité officiel et {partial} ont des données partielles. La page de chaque région classe ses destinations notées de la plus sûre à la moins sûre, avec un recalcul quotidien.',
      cardScored: '{n} avec un score',
      cardPartial: '{n} aux données partielles',
      compareTitle: 'Les six régions comparées',
      compareNote: 'Les moyennes, médianes et écarts ne portent que sur les destinations dotées d’un score officiel.',
      unassignedNote: [
        'Un territoire isolé sans score n’appartient à aucune des six régions.',
        '{n} territoires isolés sans score, comme l’Antarctique, n’appartiennent à aucune des six régions.',
      ],
      readTitle: 'Comment lire les moyennes régionales',
      readText:
        'La moyenne d’une région est la moyenne simple de ses destinations notées : chaque pays compte une fois, quels que soient sa taille ou son nombre de visiteurs. Elle décrit la région dans son ensemble et dit peu de chose d’une destination précise ; c’est pourquoi le tableau donne aussi le score le plus bas et le plus élevé. La page de chaque pays présente son propre score, ses domaines de risque et les avis gouvernementaux.',
      relatedTitle: 'Pages liées',
    },
    page: {
      description:
        '{scored} destinations sur {places} {regionIn} ont un score de sécurité officiel : classement, moyenne, écart, domaines de risque et avis gouvernementaux.',
      intro:
        '{scored} des {places} pays et territoires que nous couvrons {regionIn} ont un score de sécurité officiel. Ils sont classés ci-dessous, du plus sûr au moins sûr. Leur moyenne est de {mean} sur 10, contre une moyenne mondiale de {worldMean}.',
      introAll:
        'Les {places} pays et territoires que nous couvrons {regionIn} ont tous un score de sécurité officiel. Ils sont classés ci-dessous, du plus sûr au moins sûr. Leur moyenne est de {mean} sur 10, contre une moyenne mondiale de {worldMean}.',
      numbersTitle: 'La région en chiffres',
      bandsLabel: 'Destinations par catégorie',
      highlightsTitle: 'Scores les plus élevés et les plus bas',
      pillarsTitle: 'Domaines de risque comparés au monde',
      pillarsIntro: 'Moyenne de chacun des cinq domaines de risque parmi les destinations notées, de 0 à 10 (plus le chiffre est élevé, plus c’est sûr).',
      weakest: 'En moyenne, le plus bas des cinq {regionIn} est {pillar}, avec {value} sur 10.',
      thisRegion: 'Cette région',
      advisedText: [
        'Pour une destination {regionIn}, au moins la moitié des gouvernements qui publient un avis aux voyageurs en sont au niveau le plus élevé, « ne pas voyager ».',
        'Pour {n} destinations {regionIn}, au moins la moitié des gouvernements qui publient un avis aux voyageurs en sont au niveau le plus élevé, « ne pas voyager ».',
      ],
      rankingTitle: 'Classement par score de sécurité',
      partialTitle: 'Destinations aux données partielles',
      partialText: [
        'Une destination {regionIn} n’a pas assez de données indépendantes pour un score officiel (moins de quatre sources, ou aucune qui mesure la criminalité). Elle n’a pas de chiffre et n’est pas classée ; sa page présente les données disponibles.',
        '{n} destinations {regionIn} n’ont pas assez de données indépendantes pour un score officiel (moins de quatre sources, ou aucune qui mesure la criminalité). Elles n’ont pas de chiffre et ne sont pas classées ; chaque page présente les données disponibles.',
      ],
      partialLink: 'Pourquoi certaines destinations n’ont pas de score',
      otherRegionsTitle: 'Autres régions',
    },
    advisedTitle: 'Là où la plupart des gouvernements déconseillent de se rendre',
    advisedIntro:
      'Destinations pour lesquelles au moins la moitié des gouvernements qui publient un avis aux voyageurs en sont au niveau le plus élevé, « ne pas voyager », comptées par région :',
    methodologyLink: 'Comment les scores sont calculés',
  },
  pt: {
    hub: {
      title: 'Segurança de viagem por região (2026)',
      description:
        '{scored} países e territórios com pontuação de segurança oficial em seis regiões do mundo: médias, intervalos, destinos mais e menos seguros. Atualizado todo dia.',
      intro:
        'Cobrimos {places} países e territórios: {scored} têm uma pontuação de segurança oficial e {partial} têm dados parciais. A página de cada região ordena seus destinos com pontuação do mais seguro ao menos seguro, com recálculo diário.',
      cardScored: '{n} com pontuação',
      cardPartial: '{n} com dados parciais',
      compareTitle: 'As seis regiões comparadas',
      compareNote: 'As médias, medianas e intervalos consideram apenas os destinos com pontuação oficial.',
      unassignedNote: [
        'Um território remoto sem pontuação não pertence a nenhuma das seis regiões.',
        '{n} territórios remotos sem pontuação, como a Antártida, não pertencem a nenhuma das seis regiões.',
      ],
      readTitle: 'Como ler as médias regionais',
      readText:
        'A média de uma região é a média simples de seus destinos com pontuação: cada país conta uma vez, seja qual for o seu tamanho ou o número de visitantes. Ela descreve a região como um todo e diz pouco sobre um destino específico; por isso a tabela traz também a pontuação mais baixa e a mais alta. A página de cada país tem sua própria pontuação, suas áreas de risco e os alertas governamentais.',
      relatedTitle: 'Páginas relacionadas',
    },
    page: {
      description:
        '{scored} de {places} destinos {regionIn} têm pontuação de segurança oficial: ranking, média, intervalo, áreas de risco e alertas governamentais.',
      intro:
        '{scored} dos {places} países e territórios que cobrimos {regionIn} têm uma pontuação de segurança oficial. Eles aparecem no ranking abaixo, do mais seguro ao menos seguro. A média deles é {mean} de 10, contra uma média mundial de {worldMean}.',
      introAll:
        'Todos os {places} países e territórios que cobrimos {regionIn} têm uma pontuação de segurança oficial. Eles aparecem no ranking abaixo, do mais seguro ao menos seguro. A média deles é {mean} de 10, contra uma média mundial de {worldMean}.',
      numbersTitle: 'A região em números',
      bandsLabel: 'Destinos por faixa',
      highlightsTitle: 'Pontuações mais altas e mais baixas',
      pillarsTitle: 'Áreas de risco comparadas com o mundo',
      pillarsIntro: 'Média de cada uma das cinco áreas de risco entre os destinos com pontuação, de 0 a 10 (quanto mais alto, mais seguro).',
      weakest: 'Em média, a mais baixa das cinco {regionIn} é {pillar}, com {value} de 10.',
      thisRegion: 'Esta região',
      advisedText: [
        'Para um destino {regionIn}, pelo menos metade dos governos que publicam um alerta de viagem está no nível mais alto, “não viajar”.',
        'Para {n} destinos {regionIn}, pelo menos metade dos governos que publicam um alerta de viagem está no nível mais alto, “não viajar”.',
      ],
      rankingTitle: 'Ranking por pontuação de segurança',
      partialTitle: 'Destinos com dados parciais',
      partialText: [
        'Um destino {regionIn} não tem dados independentes suficientes para uma pontuação oficial (menos de quatro fontes, ou nenhuma que meça a criminalidade). Ele não tem número e não entra no ranking; sua página mostra os dados disponíveis.',
        '{n} destinos {regionIn} não têm dados independentes suficientes para uma pontuação oficial (menos de quatro fontes, ou nenhuma que meça a criminalidade). Eles não têm número e não entram no ranking; cada página mostra os dados disponíveis.',
      ],
      partialLink: 'Por que alguns destinos não têm pontuação',
      otherRegionsTitle: 'Outras regiões',
    },
    advisedTitle: 'Onde a maioria dos governos desaconselha viajar',
    advisedIntro:
      'Destinos para os quais pelo menos metade dos governos que publicam um alerta de viagem está no nível mais alto, “não viajar”, contados por região:',
    methodologyLink: 'Como as pontuações são calculadas',
  },
  zh: {
    hub: {
      title: '按地区划分的旅行安全 (2026)',
      description: '全球六大地区中 {scored} 个拥有官方安全评分的国家和地区：平均分、分数区间、最安全与最不安全的目的地，每日更新。',
      intro:
        '我们覆盖 {places} 个国家和地区：其中 {scored} 个有官方安全评分，{partial} 个数据不完整。每个地区的页面按从最安全到最不安全的顺序列出有评分的目的地，每日重新计算。',
      cardScored: '{n} 个有评分',
      cardPartial: '{n} 个数据不完整',
      compareTitle: '六大地区对比',
      compareNote: '平均分、中位数和分数区间只统计有官方评分的目的地。',
      unassignedNote: ['有 1 个没有评分的偏远属地不属于这六个地区中的任何一个。', '有 {n} 个没有评分的偏远属地（例如南极洲）不属于这六个地区中的任何一个。'],
      readTitle: '如何解读地区平均分',
      readText:
        '地区平均分是该地区所有有评分目的地的简单平均值：无论面积大小或游客多少，每个国家都只计一次。它描述的是整个地区的情况，对单个目的地的参考意义有限，因此表格同时列出了最低分和最高分。每个国家的页面都有各自的评分、风险领域和政府旅行警告。',
      relatedTitle: '相关页面',
    },
    page: {
      description: '{regionIn}的 {places} 个目的地中有 {scored} 个拥有官方安全评分：排名、平均分、分数区间、风险领域和政府旅行警告，每日更新。',
      intro:
        '在我们覆盖的{regionIn} {places} 个国家和地区中，有 {scored} 个拥有官方安全评分。下方按从最安全到最不安全的顺序排名。它们的平均分为 {mean}（满分 10），全球平均分为 {worldMean}。',
      introAll:
        '我们覆盖的{regionIn} {places} 个国家和地区全部拥有官方安全评分。下方按从最安全到最不安全的顺序排名。它们的平均分为 {mean}（满分 10），全球平均分为 {worldMean}。',
      numbersTitle: '地区数据概览',
      bandsLabel: '各等级的目的地数量',
      highlightsTitle: '最高分与最低分',
      pillarsTitle: '风险领域与全球对比',
      pillarsIntro: '五个风险领域各自在有评分目的地中的平均值，范围为 0 到 10（数值越高越安全）。',
      weakest: '平均而言，{regionIn}五个领域中最低的是{pillar}，为 {value}（满分 10）。',
      thisRegion: '本地区',
      advisedText: [
        '{regionIn}有 1 个目的地，在发布旅行警告的政府中至少有一半给出了最高级别“切勿前往”。',
        '{regionIn}有 {n} 个目的地，在发布旅行警告的政府中至少有一半给出了最高级别“切勿前往”。',
      ],
      rankingTitle: '按安全评分排名',
      partialTitle: '数据不完整的目的地',
      partialText: [
        '{regionIn}有 1 个目的地的独立数据不足以得出官方评分（来源不足四个，或者没有任何来源衡量犯罪情况）。它没有分数，也不参与排名；其页面会列出现有数据。',
        '{regionIn}有 {n} 个目的地的独立数据不足以得出官方评分（来源不足四个，或者没有任何来源衡量犯罪情况）。它们没有分数，也不参与排名；各自的页面会列出现有数据。',
      ],
      partialLink: '为什么有些目的地没有评分',
      otherRegionsTitle: '其他地区',
    },
    advisedTitle: '多数政府建议不要前往的地方',
    advisedIntro: '在发布旅行警告的政府中，至少有一半给出最高级别“切勿前往”的目的地，按地区统计：',
    methodologyLink: '评分的计算方法',
  },
  de: {
    hub: {
      title: 'Reisesicherheit nach Region (2026)',
      description:
        '{scored} Länder und Gebiete mit offizieller Sicherheitsbewertung in sechs Weltregionen: Durchschnitte, Spannen, sicherste und unsicherste Reiseziele.',
      intro:
        'Wir erfassen {places} Länder und Gebiete: {scored} haben eine offizielle Sicherheitsbewertung, bei {partial} ist die Datenlage unvollständig. Die Seite jeder Region listet ihre bewerteten Reiseziele vom sichersten bis zum unsichersten auf, täglich neu berechnet.',
      cardScored: '{n} mit Bewertung',
      cardPartial: '{n} mit unvollständigen Daten',
      compareTitle: 'Die sechs Regionen im Vergleich',
      compareNote: 'Durchschnitte, Mediane und Spannen beziehen sich nur auf Reiseziele mit offizieller Bewertung.',
      unassignedNote: [
        'Ein abgelegenes Gebiet ohne Bewertung gehört zu keiner der sechs Regionen.',
        '{n} abgelegene Gebiete ohne Bewertung, etwa die Antarktis, gehören zu keiner der sechs Regionen.',
      ],
      readTitle: 'So lesen Sie die regionalen Durchschnitte',
      readText:
        'Der Durchschnitt einer Region ist das einfache Mittel ihrer bewerteten Reiseziele: Jedes Land zählt einmal, unabhängig von seiner Größe oder seiner Besucherzahl. Er beschreibt die Region als Ganzes und sagt wenig über ein einzelnes Reiseziel aus; deshalb nennt die Tabelle auch die niedrigste und die höchste Bewertung. Die Seite jedes Landes zeigt dessen eigene Bewertung, Risikobereiche und Reisehinweise der Regierungen.',
      relatedTitle: 'Verwandte Seiten',
    },
    page: {
      description:
        '{scored} von {places} Reisezielen {regionIn} haben eine offizielle Sicherheitsbewertung: Rangliste, Durchschnitt, Spanne, Risikobereiche und Reisehinweise.',
      intro:
        '{scored} der {places} Länder und Gebiete, die wir {regionIn} erfassen, haben eine offizielle Sicherheitsbewertung. Sie stehen unten in der Rangliste, vom sichersten bis zum unsichersten. Ihr Durchschnitt liegt bei {mean} von 10, der weltweite Durchschnitt bei {worldMean}.',
      introAll:
        'Alle {places} Länder und Gebiete, die wir {regionIn} erfassen, haben eine offizielle Sicherheitsbewertung. Sie stehen unten in der Rangliste, vom sichersten bis zum unsichersten. Ihr Durchschnitt liegt bei {mean} von 10, der weltweite Durchschnitt bei {worldMean}.',
      numbersTitle: 'Die Region in Zahlen',
      bandsLabel: 'Reiseziele je Stufe',
      highlightsTitle: 'Höchste und niedrigste Bewertungen',
      pillarsTitle: 'Risikobereiche im Vergleich zur Welt',
      pillarsIntro: 'Durchschnitt jedes der fünf Risikobereiche über die bewerteten Reiseziele, von 0 bis 10 (höher bedeutet sicherer).',
      weakest: 'Im Durchschnitt ist {regionIn} der niedrigste der fünf Bereiche {pillar}, mit {value} von 10.',
      thisRegion: 'Diese Region',
      advisedText: [
        'Für ein Reiseziel {regionIn} steht mindestens die Hälfte der Regierungen, die einen Reisehinweis veröffentlichen, auf der höchsten Stufe, „nicht reisen“.',
        'Für {n} Reiseziele {regionIn} steht mindestens die Hälfte der Regierungen, die einen Reisehinweis veröffentlichen, auf der höchsten Stufe, „nicht reisen“.',
      ],
      rankingTitle: 'Rangliste nach Sicherheitsbewertung',
      partialTitle: 'Reiseziele mit unvollständiger Datenlage',
      partialText: [
        'Ein Reiseziel {regionIn} hat nicht genügend unabhängige Daten für eine offizielle Bewertung (weniger als vier Quellen oder keine, die die Kriminalität misst). Es trägt keine Zahl und steht nicht in der Rangliste; seine Seite zeigt die vorhandenen Daten.',
        '{n} Reiseziele {regionIn} haben nicht genügend unabhängige Daten für eine offizielle Bewertung (weniger als vier Quellen oder keine, die die Kriminalität misst). Sie tragen keine Zahl und stehen nicht in der Rangliste; jede Seite zeigt die vorhandenen Daten.',
      ],
      partialLink: 'Warum manche Reiseziele keine Bewertung haben',
      otherRegionsTitle: 'Weitere Regionen',
    },
    advisedTitle: 'Wovon die meisten Regierungen abraten',
    advisedIntro:
      'Reiseziele, bei denen mindestens die Hälfte der Regierungen, die einen Reisehinweis veröffentlichen, auf der höchsten Stufe „nicht reisen“ steht, gezählt nach Region:',
    methodologyLink: 'So werden die Bewertungen berechnet',
  },
};
