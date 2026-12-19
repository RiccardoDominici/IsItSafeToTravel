// Copy of the static sections under the compare tool: how to read a comparison, and a few pairs
// to start from. Placeholders: {weights} the five pillars with their weights (from weights.json),
// {max} the selection limit, {scored} places with an official score, {partial} places without.
// The pairs are called examples: the site has no data on which comparisons are popular.
import type { Lang } from './ui';

export interface CompareCopy {
  readTitle: string;
  /** Label + text of each point, in order. */
  score: readonly [string, string];
  bands: readonly [string, string];
  pillars: readonly [string, string];
  trend: readonly [string, string];
  selection: readonly [string, string];
  /** Appended to the selection text when some places have partial data. */
  selectionPartial: string;
  share: readonly [string, string];
  bandsCaption: string;
  examplesTitle: string;
  examplesIntro: string;
  /** Separator between a pillar and its weight list items. */
  listSeparator: string;
}

export const compareCopy: Record<Lang, CompareCopy> = {
  en: {
    readTitle: 'How to read the comparison',
    score: ['Safety score', 'From 1 to 10, where higher is safer. It is the same figure each country page shows, recalculated daily.'],
    bands: ['Bands', 'Every score falls into one of five bands. The table shows how many places are in each band today.'],
    pillars: [
      'Risk areas',
      'Five bars from 0 to 10: {weights}. The overall score weighs them in these proportions and is not the simple average of the five bars.',
    ],
    trend: ['Trend', 'The chart overlays the score history of the selected countries. The buttons under it set the period shown.'],
    selection: ['Selection', 'Up to {max} countries at a time, chosen among the {scored} that have an official score.'],
    selectionPartial: 'The {partial} places with partial data cannot be compared: they have no score to set side by side.',
    share: ['Sharing', 'The selection is kept in the page address, so the link can be saved or sent as it is.'],
    bandsCaption: 'Places per score band today',
    examplesTitle: 'Comparisons to start from',
    examplesIntro: 'A few pairs of destinations with today’s scores. Choose one to load it in the tool above.',
    listSeparator: ', ',
  },
  it: {
    readTitle: 'Come leggere il confronto',
    score: ['Punteggio di sicurezza', 'Da 1 a 10: più alto significa più sicuro. È lo stesso numero mostrato nella pagina di ogni paese, ricalcolato ogni giorno.'],
    bands: ['Fasce', 'Ogni punteggio rientra in una di cinque fasce. La tabella mostra quante destinazioni si trovano oggi in ciascuna.'],
    pillars: [
      'Aree di rischio',
      'Cinque barre da 0 a 10: {weights}. Il punteggio complessivo le pesa in queste proporzioni e non è la media semplice delle cinque barre.',
    ],
    trend: ['Andamento', 'Il grafico sovrappone lo storico dei punteggi dei paesi selezionati. I pulsanti sotto il grafico scelgono il periodo mostrato.'],
    selection: ['Selezione', 'Fino a {max} paesi alla volta, scelti tra i {scored} che hanno un punteggio ufficiale.'],
    selectionPartial: 'Le {partial} destinazioni con dati parziali non si possono confrontare: non hanno un punteggio da affiancare.',
    share: ['Condivisione', 'La selezione resta nell’indirizzo della pagina: il link si può salvare o inviare così com’è.'],
    bandsCaption: 'Destinazioni per fascia di punteggio oggi',
    examplesTitle: 'Confronti da cui partire',
    examplesIntro: 'Alcune coppie di destinazioni con i punteggi di oggi. Scegline una per caricarla nello strumento qui sopra.',
    listSeparator: ', ',
  },
  es: {
    readTitle: 'Cómo leer la comparación',
    score: ['Puntuación de seguridad', 'De 1 a 10: cuanto más alta, más seguro. Es la misma cifra que muestra la página de cada país, recalculada a diario.'],
    bands: ['Categorías', 'Cada puntuación cae en una de cinco categorías. La tabla muestra cuántos destinos hay hoy en cada una.'],
    pillars: [
      'Áreas de riesgo',
      'Cinco barras de 0 a 10: {weights}. La puntuación global las pondera en estas proporciones y no es la media simple de las cinco barras.',
    ],
    trend: ['Tendencia', 'El gráfico superpone el historial de puntuaciones de los países seleccionados. Los botones de debajo fijan el periodo mostrado.'],
    selection: ['Selección', 'Hasta {max} países a la vez, elegidos entre los {scored} que tienen puntuación oficial.'],
    selectionPartial: 'Los {partial} destinos con datos parciales no se pueden comparar: no tienen una puntuación que poner al lado.',
    share: ['Compartir', 'La selección se guarda en la dirección de la página, así que el enlace se puede guardar o enviar tal cual.'],
    bandsCaption: 'Destinos por categoría de puntuación hoy',
    examplesTitle: 'Comparaciones para empezar',
    examplesIntro: 'Algunas parejas de destinos con las puntuaciones de hoy. Elige una para cargarla en la herramienta de arriba.',
    listSeparator: ', ',
  },
  fr: {
    readTitle: 'Comment lire la comparaison',
    score: ['Score de sécurité', 'De 1 à 10 : plus il est élevé, plus c’est sûr. C’est le même chiffre que sur la page de chaque pays, recalculé chaque jour.'],
    bands: ['Catégories', 'Chaque score entre dans l’une de cinq catégories. Le tableau indique combien de destinations se trouvent aujourd’hui dans chacune.'],
    pillars: [
      'Domaines de risque',
      'Cinq barres de 0 à 10 : {weights}. Le score global les pondère dans ces proportions et n’est pas la moyenne simple des cinq barres.',
    ],
    trend: ['Tendance', 'Le graphique superpose l’historique des scores des pays sélectionnés. Les boutons placés dessous règlent la période affichée.'],
    selection: ['Sélection', 'Jusqu’à {max} pays à la fois, choisis parmi les {scored} qui ont un score officiel.'],
    selectionPartial: 'Les {partial} destinations aux données partielles ne peuvent pas être comparées : elles n’ont pas de score à mettre côte à côte.',
    share: ['Partage', 'La sélection est conservée dans l’adresse de la page : le lien peut être enregistré ou envoyé tel quel.'],
    bandsCaption: 'Destinations par catégorie de score aujourd’hui',
    examplesTitle: 'Comparaisons pour commencer',
    examplesIntro: 'Quelques paires de destinations avec les scores du jour. Choisissez-en une pour la charger dans l’outil ci-dessus.',
    listSeparator: ', ',
  },
  pt: {
    readTitle: 'Como ler a comparação',
    score: ['Pontuação de segurança', 'De 1 a 10: quanto mais alta, mais seguro. É o mesmo número mostrado na página de cada país, recalculado diariamente.'],
    bands: ['Faixas', 'Cada pontuação cai em uma de cinco faixas. A tabela mostra quantos destinos estão hoje em cada uma.'],
    pillars: [
      'Áreas de risco',
      'Cinco barras de 0 a 10: {weights}. A pontuação geral as pondera nessas proporções e não é a média simples das cinco barras.',
    ],
    trend: ['Tendência', 'O gráfico sobrepõe o histórico de pontuações dos países selecionados. Os botões abaixo dele definem o período exibido.'],
    selection: ['Seleção', 'Até {max} países por vez, escolhidos entre os {scored} que têm pontuação oficial.'],
    selectionPartial: 'Os {partial} destinos com dados parciais não podem ser comparados: não têm uma pontuação para colocar lado a lado.',
    share: ['Compartilhamento', 'A seleção fica no endereço da página, então o link pode ser salvo ou enviado como está.'],
    bandsCaption: 'Destinos por faixa de pontuação hoje',
    examplesTitle: 'Comparações para começar',
    examplesIntro: 'Alguns pares de destinos com as pontuações de hoje. Escolha um para carregá-lo na ferramenta acima.',
    listSeparator: ', ',
  },
  zh: {
    readTitle: '如何解读对比结果',
    score: ['安全评分', '范围为 1 到 10，分数越高越安全。它与各国页面上显示的数字相同，每日重新计算。'],
    bands: ['等级', '每个评分都属于五个等级之一。下表显示目前每个等级中有多少个目的地。'],
    pillars: ['风险领域', '五个条形图，范围为 0 到 10：{weights}。综合评分按这些比例加权，并不是五个条形图的简单平均值。'],
    trend: ['趋势', '图表将所选国家的评分历史叠加显示，图表下方的按钮用于选择显示的时间范围。'],
    selection: ['选择范围', '每次最多选择 {max} 个国家，可从 {scored} 个拥有官方评分的国家和地区中选择。'],
    selectionPartial: '{partial} 个数据不完整的目的地无法参与对比：它们没有可以并排比较的评分。',
    share: ['分享', '所选国家会保存在页面地址中，因此可以直接保存或发送该链接。'],
    bandsCaption: '目前各评分等级的目的地数量',
    examplesTitle: '可以从这些对比开始',
    examplesIntro: '以下是几组目的地及其今天的评分。选择其中一组，即可在上方的工具中加载。',
    listSeparator: '、',
  },
  de: {
    readTitle: 'So lesen Sie den Vergleich',
    score: ['Sicherheitsbewertung', 'Von 1 bis 10: je höher, desto sicherer. Es ist dieselbe Zahl wie auf der Seite des jeweiligen Landes, täglich neu berechnet.'],
    bands: ['Stufen', 'Jede Bewertung fällt in eine von fünf Stufen. Die Tabelle zeigt, wie viele Reiseziele heute in jeder Stufe liegen.'],
    pillars: [
      'Risikobereiche',
      'Fünf Balken von 0 bis 10: {weights}. Die Gesamtbewertung gewichtet sie in diesen Anteilen und ist nicht der einfache Durchschnitt der fünf Balken.',
    ],
    trend: ['Verlauf', 'Das Diagramm legt den Bewertungsverlauf der ausgewählten Länder übereinander. Die Schaltflächen darunter legen den gezeigten Zeitraum fest.'],
    selection: ['Auswahl', 'Bis zu {max} Länder gleichzeitig, ausgewählt aus den {scored} mit offizieller Bewertung.'],
    selectionPartial: 'Die {partial} Reiseziele mit unvollständiger Datenlage lassen sich nicht vergleichen: Sie haben keine Bewertung, die man danebenstellen könnte.',
    share: ['Teilen', 'Die Auswahl steht in der Adresse der Seite; der Link lässt sich so speichern oder weitergeben.'],
    bandsCaption: 'Reiseziele je Bewertungsstufe heute',
    examplesTitle: 'Vergleiche für den Einstieg',
    examplesIntro: 'Einige Paare von Reisezielen mit den heutigen Bewertungen. Wählen Sie eines aus, um es oben im Werkzeug zu laden.',
    listSeparator: ', ',
  },
};

/**
 * Pairs offered as starting points: destinations a traveller plausibly weighs against each other
 * (neighbours or same kind of trip). Editorial picks, not usage data. A pair is shown only when
 * both places have an official score.
 */
export const EXAMPLE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['ESP', 'PRT'],
  ['GRC', 'TUR'],
  ['THA', 'VNM'],
  ['JPN', 'KOR'],
  ['MEX', 'CRI'],
  ['USA', 'CAN'],
  ['AUS', 'NZL'],
  ['MAR', 'EGY'],
];
