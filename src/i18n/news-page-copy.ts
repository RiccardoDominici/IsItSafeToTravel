// Copy of the /news/ page that is not an event template: the heading and note of the "earlier
// events" fallback (lib/news-archive.ts) and the section that says what makes the news. Event
// headlines and details stay in ui.ts (`news.*`), rendered by lib/news.ts.
//
// Every number is a placeholder filled from src/pipeline/news/types.ts by the page, so the text
// cannot drift from the engine: {days} ARCHIVE_DAYS, {minLevel} SEVERE_ADVISORY_MIN_LEVEL,
// {jump} SCORE_JUMP_MIN, {hyst} BAND_HYSTERESIS, {rankMax} RANK_OVERTAKE_MAX_RANK,
// {gap} RANK_OVERTAKE_MIN_GAP, {move} RANK_OVERTAKE_MIN_MOVE, {gapDays} MAX_DIFF_GAP_DAYS,
// {cap} MAX_EVENTS_PER_DAY, {issuers} the MAJOR_ISSUERS names. The rules are the ones in
// src/pipeline/news/engine.ts and cooldown.ts; nothing here says why a period was quiet.
import type { Lang } from './ui';
import type { NewsEventType } from '../pipeline/news/types';

export interface NewsPageCopy {
  /** H2 above events older than the rolling window. */
  earlierHeading: string;
  /** Says plainly that the cards below are not current. {days} */
  earlierNote: string;
  howTitle: string;
  howIntro: string;
  /** One sentence per event type, shown next to the type's label (ui.ts `news.kicker.*`). */
  types: Record<NewsEventType, string>;
  rules: string;
  methodologyLink: string;
  /** Separator between the issuer names in {issuers}. */
  listSeparator: string;
}

export const newsPageCopy: Record<Lang, NewsPageCopy> = {
  en: {
    earlierHeading: 'Latest recorded changes',
    earlierNote:
      'No change has crossed the news thresholds in the past {days} days. These are the most recent ones on record. Each card shows the date the change was detected, and its score or advisory level is the one of that day, not today’s.',
    howTitle: 'What makes the news',
    howIntro:
      'Nothing on this page is written by hand. Once a day the new scores are compared with those of the previous day, and only the differences that cross fixed thresholds are published:',
    types: {
      severe_advisory:
        'One of four governments ({issuers}) raises its travel advisory for a destination to level {minLevel} or higher.',
      score_jump: 'The official score of a country moves by {jump} points or more from one day to the next.',
      band_change:
        'The score moves into another band (the boundaries are 5, 6, 7 and 8) and ends at least {hyst} beyond the boundary, so a score that hovers on it is not reported.',
      top10_change: 'A country enters or leaves the ten safest in the ranking.',
      rank_overtake:
        'Within the first {rankMax} places of the ranking, a country climbs past another. The two scores must be at least {gap} apart and at least one must have moved by {move} or more.',
      new_country: 'A place appears in the data for the first time with enough sources for an official score.',
    },
    rules:
      'Score, band and ranking changes are reported only for places that have an official score on both days, and not for places whose score rests on limited data. Advisory changes are reported for every place. Nothing is published on a day when the input data was corrected, and when the previous snapshot is more than {gapDays} days old only new places are reported. A change that has just been reported is not repeated for a while, and one day holds at most {cap} items.',
    methodologyLink: 'How the scores are calculated',
    listSeparator: ', ',
  },
  it: {
    earlierHeading: 'Ultimi cambiamenti registrati',
    earlierNote:
      'Negli ultimi {days} giorni nessun cambiamento ha superato le soglie delle notizie. Questi sono i più recenti in archivio. Ogni scheda riporta la data in cui il cambiamento è stato rilevato; il punteggio o il livello di allerta è quello di quel giorno, non quello di oggi.',
    howTitle: 'Che cosa fa notizia',
    howIntro:
      'Niente in questa pagina è scritto a mano. Una volta al giorno i nuovi punteggi vengono confrontati con quelli del giorno precedente e si pubblicano solo le differenze che superano soglie fisse:',
    types: {
      severe_advisory:
        'Uno di quattro governi ({issuers}) alza l’avviso di viaggio per una destinazione al livello {minLevel} o superiore.',
      score_jump: 'Il punteggio ufficiale di un paese cambia di almeno {jump} punti da un giorno all’altro.',
      band_change:
        'Il punteggio passa in un’altra fascia (i confini sono 5, 6, 7 e 8) e si ferma almeno {hyst} oltre il confine: un punteggio che oscilla sul confine non viene segnalato.',
      top10_change: 'Un paese entra tra i dieci più sicuri della classifica, oppure ne esce.',
      rank_overtake:
        'Nelle prime {rankMax} posizioni della classifica un paese ne supera un altro. I due punteggi devono distare almeno {gap} e almeno uno deve essersi mosso di {move} o più.',
      new_country: 'Una destinazione compare per la prima volta nei dati con fonti sufficienti per un punteggio ufficiale.',
    },
    rules:
      'I cambiamenti di punteggio, fascia e classifica sono segnalati solo per le destinazioni che hanno un punteggio ufficiale in entrambi i giorni, e non per quelle il cui punteggio si basa su dati limitati. I cambiamenti degli avvisi governativi sono segnalati per tutte le destinazioni. Non si pubblica nulla nei giorni in cui i dati di ingresso sono stati corretti, e se la rilevazione precedente ha più di {gapDays} giorni si segnalano solo le nuove destinazioni. Un cambiamento appena segnalato non viene ripetuto per un certo periodo, e ogni giorno contiene al massimo {cap} notizie.',
    methodologyLink: 'Come vengono calcolati i punteggi',
    listSeparator: ', ',
  },
  es: {
    earlierHeading: 'Últimos cambios registrados',
    earlierNote:
      'En los últimos {days} días ningún cambio ha superado los umbrales de las noticias. Estos son los más recientes del archivo. Cada tarjeta indica la fecha en que se detectó el cambio; la puntuación o el nivel de alerta es el de ese día, no el de hoy.',
    howTitle: 'Qué es noticia',
    howIntro:
      'Nada de esta página se escribe a mano. Una vez al día las nuevas puntuaciones se comparan con las del día anterior y solo se publican las diferencias que superan umbrales fijos:',
    types: {
      severe_advisory:
        'Uno de cuatro gobiernos ({issuers}) eleva su aviso de viaje para un destino al nivel {minLevel} o superior.',
      score_jump: 'La puntuación oficial de un país cambia {jump} puntos o más de un día para otro.',
      band_change:
        'La puntuación pasa a otra categoría (los límites son 5, 6, 7 y 8) y queda al menos {hyst} más allá del límite: una puntuación que oscila sobre el límite no se comunica.',
      top10_change: 'Un país entra entre los diez más seguros de la clasificación o sale de ellos.',
      rank_overtake:
        'Dentro de los {rankMax} primeros puestos de la clasificación, un país adelanta a otro. Las dos puntuaciones deben estar separadas al menos {gap} y al menos una debe haberse movido {move} o más.',
      new_country: 'Un destino aparece por primera vez en los datos con fuentes suficientes para una puntuación oficial.',
    },
    rules:
      'Los cambios de puntuación, categoría y clasificación solo se comunican para los destinos que tienen puntuación oficial en ambos días, y no para aquellos cuya puntuación se apoya en datos limitados. Los cambios en los avisos gubernamentales se comunican para todos los destinos. No se publica nada el día en que se corrigen los datos de entrada, y si la medición anterior tiene más de {gapDays} días solo se comunican los destinos nuevos. Un cambio recién comunicado no se repite durante un tiempo, y cada día contiene como máximo {cap} noticias.',
    methodologyLink: 'Cómo se calculan las puntuaciones',
    listSeparator: ', ',
  },
  fr: {
    earlierHeading: 'Derniers changements enregistrés',
    earlierNote:
      'Au cours des {days} derniers jours, aucun changement n’a franchi les seuils des actualités. Voici les plus récents conservés en archive. Chaque carte indique la date à laquelle le changement a été détecté ; le score ou le niveau d’alerte est celui de ce jour-là, pas celui d’aujourd’hui.',
    howTitle: 'Ce qui fait l’actualité',
    howIntro:
      'Rien sur cette page n’est rédigé à la main. Une fois par jour, les nouveaux scores sont comparés à ceux de la veille, et seuls les écarts qui franchissent des seuils fixes sont publiés :',
    types: {
      severe_advisory:
        'L’un de quatre gouvernements ({issuers}) relève son avis aux voyageurs pour une destination au niveau {minLevel} ou plus.',
      score_jump: 'Le score officiel d’un pays varie d’au moins {jump} point d’un jour à l’autre.',
      band_change:
        'Le score passe dans une autre catégorie (les limites sont 5, 6, 7 et 8) et s’arrête à au moins {hyst} au-delà de la limite : un score qui oscille sur la limite n’est pas signalé.',
      top10_change: 'Un pays entre parmi les dix plus sûrs du classement, ou en sort.',
      rank_overtake:
        'Dans les {rankMax} premières places du classement, un pays en dépasse un autre. Les deux scores doivent être séparés d’au moins {gap} et l’un des deux doit avoir bougé de {move} ou plus.',
      new_country: 'Une destination apparaît pour la première fois dans les données avec assez de sources pour un score officiel.',
    },
    rules:
      'Les changements de score, de catégorie et de classement ne sont signalés que pour les destinations qui ont un score officiel les deux jours, et pas pour celles dont le score repose sur des données limitées. Les changements d’avis gouvernementaux sont signalés pour toutes les destinations. Rien n’est publié le jour où les données d’entrée sont corrigées, et lorsque le relevé précédent date de plus de {gapDays} jours, seules les nouvelles destinations sont signalées. Un changement qui vient d’être signalé n’est pas répété pendant un certain temps, et une journée compte au maximum {cap} actualités.',
    methodologyLink: 'Comment les scores sont calculés',
    listSeparator: ', ',
  },
  pt: {
    earlierHeading: 'Últimas mudanças registradas',
    earlierNote:
      'Nos últimos {days} dias nenhuma mudança ultrapassou os limites das notícias. Estas são as mais recentes do arquivo. Cada cartão traz a data em que a mudança foi detectada; a pontuação ou o nível de alerta é o daquele dia, não o de hoje.',
    howTitle: 'O que vira notícia',
    howIntro:
      'Nada nesta página é escrito à mão. Uma vez por dia as novas pontuações são comparadas com as do dia anterior, e só são publicadas as diferenças que ultrapassam limites fixos:',
    types: {
      severe_advisory:
        'Um de quatro governos ({issuers}) eleva seu alerta de viagem para um destino ao nível {minLevel} ou superior.',
      score_jump: 'A pontuação oficial de um país muda {jump} ponto ou mais de um dia para o outro.',
      band_change:
        'A pontuação passa para outra faixa (os limites são 5, 6, 7 e 8) e fica pelo menos {hyst} além do limite: uma pontuação que oscila sobre o limite não é noticiada.',
      top10_change: 'Um país entra entre os dez mais seguros do ranking ou sai deles.',
      rank_overtake:
        'Nas {rankMax} primeiras posições do ranking, um país ultrapassa outro. As duas pontuações devem estar separadas por pelo menos {gap} e ao menos uma deve ter mudado {move} ou mais.',
      new_country: 'Um destino aparece pela primeira vez nos dados com fontes suficientes para uma pontuação oficial.',
    },
    rules:
      'Mudanças de pontuação, faixa e ranking só são noticiadas para destinos que têm pontuação oficial nos dois dias, e não para aqueles cuja pontuação se apoia em dados limitados. Mudanças nos alertas governamentais são noticiadas para todos os destinos. Nada é publicado no dia em que os dados de entrada são corrigidos, e, quando a medição anterior tem mais de {gapDays} dias, só os destinos novos são noticiados. Uma mudança recém-noticiada não é repetida por algum tempo, e cada dia traz no máximo {cap} notícias.',
    methodologyLink: 'Como as pontuações são calculadas',
    listSeparator: ', ',
  },
  zh: {
    earlierHeading: '最近记录的变化',
    earlierNote:
      '过去 {days} 天内没有任何变化达到新闻阈值。以下是存档中最近的几条记录。每张卡片都标有发现变化的日期，其中的评分或警告级别是当天的数值，而不是今天的数值。',
    howTitle: '哪些变化会成为新闻',
    howIntro: '本页内容均非人工撰写。系统每天将最新评分与前一天的评分比较一次，只发布超过固定阈值的差异：',
    types: {
      severe_advisory: '四个政府（{issuers}）之一将某个目的地的旅行警告上调至 {minLevel} 级或更高。',
      score_jump: '某个国家的官方评分与前一天相比变动 {jump} 分或以上。',
      band_change: '评分进入另一个等级（分界线为 5、6、7 和 8），并且越过分界线至少 {hyst}；仅在分界线附近波动的评分不会被报道。',
      top10_change: '某个国家进入或退出排名中最安全的前十名。',
      rank_overtake: '在排名前 {rankMax} 位之内，一个国家超过另一个国家。两者的评分至少相差 {gap}，并且至少其中之一的变动达到 {move} 或以上。',
      new_country: '某个目的地首次出现在数据中，并且数据来源足以得出官方评分。',
    },
    rules:
      '评分、等级和排名的变化只针对前后两天都有官方评分的目的地进行报道，评分所依据的数据有限的目的地不在其列。政府旅行警告的变化则针对所有目的地进行报道。输入数据被更正的当天不发布任何新闻；如果上一次快照距今超过 {gapDays} 天，则只报道新增的目的地。刚报道过的变化在一段时间内不会重复，每天最多发布 {cap} 条新闻。',
    methodologyLink: '评分的计算方法',
    listSeparator: '、',
  },
  de: {
    earlierHeading: 'Zuletzt erfasste Änderungen',
    earlierNote:
      'In den vergangenen {days} Tagen hat keine Änderung die Nachrichtenschwellen überschritten. Dies sind die jüngsten Einträge im Archiv. Jede Karte nennt das Datum, an dem die Änderung festgestellt wurde; die Bewertung oder die Warnstufe ist der Stand jenes Tages, nicht der heutige.',
    howTitle: 'Was zur Nachricht wird',
    howIntro:
      'Nichts auf dieser Seite wird von Hand geschrieben. Einmal täglich werden die neuen Bewertungen mit denen des Vortags verglichen, und veröffentlicht werden nur Unterschiede, die feste Schwellen überschreiten:',
    types: {
      severe_advisory:
        'Eine von vier Regierungen ({issuers}) hebt ihren Reisehinweis für ein Reiseziel auf Stufe {minLevel} oder höher an.',
      score_jump: 'Die offizielle Bewertung eines Landes ändert sich von einem Tag auf den anderen um {jump} Punkte oder mehr.',
      band_change:
        'Die Bewertung wechselt in eine andere Stufe (die Grenzen liegen bei 5, 6, 7 und 8) und liegt danach mindestens {hyst} jenseits der Grenze: Eine Bewertung, die um die Grenze schwankt, wird nicht gemeldet.',
      top10_change: 'Ein Land rückt unter die zehn sichersten der Rangliste auf oder fällt aus ihnen heraus.',
      rank_overtake:
        'Innerhalb der ersten {rankMax} Plätze der Rangliste überholt ein Land ein anderes. Die beiden Bewertungen müssen mindestens {gap} auseinanderliegen, und mindestens eine muss sich um {move} oder mehr bewegt haben.',
      new_country: 'Ein Reiseziel erscheint zum ersten Mal in den Daten und hat genügend Quellen für eine offizielle Bewertung.',
    },
    rules:
      'Änderungen von Bewertung, Stufe und Rang werden nur für Reiseziele gemeldet, die an beiden Tagen eine offizielle Bewertung haben, und nicht für solche, deren Bewertung auf begrenzten Daten beruht. Änderungen der Reisehinweise werden für alle Reiseziele gemeldet. An einem Tag, an dem die Eingangsdaten korrigiert wurden, wird nichts veröffentlicht, und wenn der vorherige Stand älter als {gapDays} Tage ist, werden nur neue Reiseziele gemeldet. Eine gerade gemeldete Änderung wird eine Zeit lang nicht wiederholt, und ein Tag enthält höchstens {cap} Meldungen.',
    methodologyLink: 'So werden die Bewertungen berechnet',
    listSeparator: ', ',
  },
};

export { fill as fillCopy } from './stats-labels-copy';
