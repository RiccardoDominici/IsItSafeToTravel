import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { classifyEePage, eeDestinationUrl, eeSentenceLevel } from '../fetchers/advisory-page-ee.js';
import { classifyIePage } from '../fetchers/advisory-page-ie.js';
import { classifyCzPage } from '../fetchers/advisory-page-cz.js';
import { classifyPtPage } from '../fetchers/advisory-page-pt.js';
import { isUkTravelAdviceDocument, parseUkResponse } from '../fetchers/advisories-uk.js';
import { normalizeCnLevel, normalizeFiLevel, normalizeSeLevel } from '../normalize/advisory-levels.js';
import { SE_INDEX_URL, classifySePage, parseSeIndex, seAdviceLevel } from '../fetchers/advisory-page-se.js';

/**
 * "Recognised page, no warning" is level 1; "unrecognised page" is nothing.
 *
 * Follow-up to the 2026-12-12..18 Danish incident: ee, ie, cz, pt and uk still turned any
 * 200 response into level 1. Each parser now needs the page's identity (template marker and
 * the requested URL in the page's own canonical/og:url/menu) and the issuer's advisory
 * section. The fixtures copy the markup of the live pages of 2026-12-18, cut to the parts
 * the classifiers read.
 */

const GARBAGE: Record<string, string> = {
  'empty string': '',
  'empty shell': '<html><head><title></title></head><body></body></html>',
  'bot challenge': '<html><body><h1>Just a moment...</h1><p>Checking your browser before accessing the site</p></body></html>',
  'error page with status 200': '<html><body><h1>Not Found</h1><p>The requested page was not found</p></body></html>',
  'not html at all': '{"error":"service unavailable"}',
  'page that only looks similar':
    '<html><body><h3 class="accordion__title">Frequently asked questions</h3><div id="varovani"></div>' +
    '<div class="com-content-article__body">Some other article with more than twenty characters.</div>' +
    '<div class="alerts destination-content__alerts"></div></body></html>',
};

// --- Estonia ---------------------------------------------------------------------------

const eePage = (slug: string, alerts: string[], content: string, bodyClass = 'single single-destination'): string =>
  `<html><head><link rel="canonical" href="https://reisitargalt.vm.ee/sihtkoht/${slug}/"></head>` +
  `<body class="${bodyClass}"><main><h1>X</h1><div class="alerts  destination-content__alerts">` +
  alerts.map((a) => `<div class="alerts__item alerts__item--yellow"><div class="alerts__text text">${a}</div></div>`).join('') +
  `</div><div class="destination-content__content">${content}</div></main></body></html>`;
const ee = (slug: string, alerts: string[], content = '<p>Viisa ei ole vajalik.</p>') =>
  classifyEePage(eePage(slug, alerts, content), eeDestinationUrl(slug));

describe('Estonia: classifyEePage', () => {
  it('garbage, shells, challenges and look-alikes are null', () => {
    for (const [name, html] of Object.entries(GARBAGE)) {
      assert.equal(classifyEePage(html, eeDestinationUrl('andorra')), null, name);
    }
  });

  it("another destination's page and the homepage are null", () => {
    assert.equal(classifyEePage(eePage('afganistan', [], '<p>x</p>'), eeDestinationUrl('andorra')), null);
    const home = eePage('andorra', [], '<p>x</p>', 'home page').replace('destination-content__alerts', 'front-hero__alerts');
    assert.equal(classifyEePage(home, eeDestinationUrl('andorra')), null);
  });

  it('a destination page without its warning box or its text is null', () => {
    const noBox = eePage('andorra', [], '<p>x</p>').replace('destination-content__alerts', 'other');
    assert.equal(classifyEePage(noBox, eeDestinationUrl('andorra')), null);
    const noText = eePage('andorra', [], '<p>x</p>').replace('destination-content__content', 'other');
    assert.equal(classifyEePage(noText, eeDestinationUrl('andorra')), null);
  });

  it('a recognised page with an empty warning box and no advice in the text is level 1', () => {
    assert.equal(ee('andorra', []), 1);
  });

  it('words outside travel advice no longer set the level (United States, Singapore)', () => {
    const text =
      '<p>Soovitame hoiduda meeleavaldustel osalemisest ning piirkondadest, kus need toimuvad tuleks võimalikult kiirest lahkuda.</p>' +
      '<p>Kui Teie viisa on muutunud kehtetuks, tuleb Teil riigist lahkuda.</p>';
    assert.equal(ee('ameerika-uhendriigid', [], text), 1);
  });

  it('the warning box is read by its wording', () => {
    assert.equal(ee('afganistan', ['Soovitame riiki reisimist täielikult vältida.']), 4);
    assert.equal(ee('liibanon', ['Soovitame Liibanoni mitte reisida. Palume olla tähelepanelik.']), 4);
    assert.equal(ee('kuuba', ['Soovitame ilma tungiva vajaduseta Kuubale reisimist vältida.']), 3);
    assert.equal(ee('suuria', ['Soovitame Süüriat reisisihtkohana vältida.']), 3);
    assert.equal(ee('india', ['Välisministeerium soovitab tungivalt vältida reisimist Pakistaniga piirnevatele aladele, sealhulgas Kashmiri.']), 2);
    assert.equal(ee('katar', ['Soovitame Katari reisides olla väga tähelepanelik.']), 2);
    assert.equal(ee('albaania', ['Soovitame jälgida kohalikku meediat, vältida rahvakogunemisi.']), 2);
  });

  it('advice written only in the country text counts (Central African Republic, Mauritania)', () => {
    const car = '<p>Seoses pingelise olukorraga regioonis soovitame Kesk-Aafrika Vabariiki reisisihtkohana vältida ja kõigil riigis olevatel Eesti kodanikel soovitame riigist lahkuda.</p>';
    assert.equal(ee('kesk-aafrika-vabariik', [], car), 4);
    assert.equal(ee('mauritaania', [], '<p>Vältimatu vajaduseta mitte reisida Mauritaaniasse.</p>'), 3);
    assert.equal(ee('keenia', [], '<p>Soovitame Somaaliaga piirnevatele aladele mitte reisida.</p>'), 2);
  });

  it('a border-control notice is information; a warning the parser cannot read is null', () => {
    assert.equal(ee('saksamaa', ['Saksamaa taaskehtestas ajutise piirikontrolli maismaapiiril.']), 1);
    assert.equal(ee('x', ['Ärge sõitke sinna.']), null);
    assert.equal(ee('x', ['']), null);
  });

  it('advice to a subgroup is not advice to everyone', () => {
    assert.equal(eeSentenceLevel('Keeruliste terviseprobleemidega reisijatel soovitame Kuubale mitte reisida.'), 0);
  });
});

// --- Ireland ---------------------------------------------------------------------------

const IE_URL = 'https://www.ireland.ie/en/dfa/overseas-travel/advice/france/';
const iePage = (rating: string, opts: { template?: string; url?: string; heading?: boolean } = {}): string =>
  `<html><head><link rel="canonical" href="${opts.url ?? IE_URL}"></head>` +
  `<body class="${opts.template ?? 'template-travel-country-page'}"><main><div class="wrapper">` +
  (opts.heading === false ? '' : '<div class="security-status-heading"><h2 class="travel_country_security">Security Status</h2></div>') +
  `<div class="accordion_travel accordion"><h3 class="accordion__title">${rating}</h3></div></div>` +
  '<div class="wrapper"><div class="accordion"><h3 class="accordion__title">Safety and security</h3></div></div></main></body></html>';

describe('Ireland: classifyIePage', () => {
  it('garbage, shells, challenges and look-alikes are null', () => {
    for (const [name, html] of Object.entries(GARBAGE)) assert.equal(classifyIePage(html, IE_URL), null, name);
  });

  it('the four published ratings map to 1-4, level 1 included', () => {
    assert.equal(classifyIePage(iePage('Normal Precautions'), IE_URL), 1);
    assert.equal(classifyIePage(iePage('High Degree of Caution'), IE_URL), 2);
    assert.equal(classifyIePage(iePage('Avoid Non-Essential Travel'), IE_URL), 3);
    assert.equal(classifyIePage(iePage('Do Not Travel'), IE_URL), 4);
  });

  it('an unknown rating, another template, another country or a missing heading is null', () => {
    assert.equal(classifyIePage(iePage('Travel to France overview'), IE_URL), null);
    assert.equal(classifyIePage(iePage('Normal Precautions', { template: 'template-free-form-page' }), IE_URL), null);
    assert.equal(classifyIePage(iePage('Normal Precautions', { url: IE_URL.replace('france', 'spain') }), IE_URL), null);
    assert.equal(classifyIePage(iePage('Normal Precautions', { heading: false }), IE_URL), null);
  });
});

// --- Czechia ---------------------------------------------------------------------------

const CZ_PATH = '/jnp/cz/encyklopedie_statu/evropa/rakousko/cestovani/index.html';
const czPage = (section: string, path = CZ_PATH): string =>
  `<html><body><div id="submenu"><a href="${path}">cestování</a><a href="${path.replace('cestovani', 'ekonomika')}">ekonomika</a></div>` +
  `<h1>cestování</h1>${section}</body></html>`;
const CZ_CALM =
  '<div id="varovani"><h2>Aktuální doporučení a varování</h2><p class="article_list_varovani">' +
  'Nebylo nalezeno žádné aktuální upozornění nebo varování pro cesty.</p></div>';
const CZ_EMPTY = '<div id="varovani"><h2>Aktuální doporučení a varování</h2><section class="article_list_varovani"> </section></div>';
const CZ_WARN =
  '<div id="varovani"><h2>Aktuální doporučení a varování</h2><section class="article_list_varovani">' +
  '<a href="/jnp/cz/cestujeme/aktualni_doporuceni_a_varovani/x.html">Varování před cestami</a></section></div>';

describe('Czechia: classifyCzPage', () => {
  it('garbage, shells, challenges and look-alikes are null', () => {
    for (const [name, html] of Object.entries(GARBAGE)) assert.equal(classifyCzPage(html, CZ_PATH), null, name);
  });

  it("the ministry's own 'no current warning' sentence is the only road to calm", () => {
    assert.deepEqual(classifyCzPage(czPage(CZ_CALM), CZ_PATH), { kind: 'calm' });
  });

  it('an empty warning list without that sentence is null (Cameroon, China, Italy on 2026-12-18)', () => {
    assert.equal(classifyCzPage(czPage(CZ_EMPTY), CZ_PATH), null);
  });

  it('warning links are returned for the article reader', () => {
    assert.deepEqual(classifyCzPage(czPage(CZ_WARN), CZ_PATH), {
      kind: 'warnings',
      links: ['/jnp/cz/cestujeme/aktualni_doporuceni_a_varovani/x.html'],
    });
  });

  it("no warning section, or another country's page, is null", () => {
    assert.equal(classifyCzPage(czPage(''), CZ_PATH), null);
    assert.equal(classifyCzPage(czPage(CZ_CALM, CZ_PATH.replace('rakousko', 'belgie')), CZ_PATH), null);
  });
});

// --- Portugal --------------------------------------------------------------------------

const PT_URL = 'https://portaldascomunidades.mne.gov.pt/pt/vai-viajar/conselhos-aos-viajantes/europa/italia';
const ptPage = (body: string, url = PT_URL): string =>
  `<html><head><meta property="og:url" content="${url}"></head><body><h1>Itália</h1>` +
  `<div class="com-content-article item-page"><div class="com-content-article__body">${body}</div></div></body></html>`;
const PT_HEAD = '<p>Última atualização: 04/08/2026</p><p>Nota importante</p><p>As presentes informações não têm natureza vinculativa.</p>';
const PT_APP = '<p>APP REGISTO VIAJANTE</p><p>Recomenda-se o registo das viagens.</p><div>Informação geral Clima mediterrânico.</div>';

describe('Portugal: classifyPtPage', () => {
  it('garbage, shells, challenges and look-alikes are null', () => {
    for (const [name, html] of Object.entries(GARBAGE)) assert.equal(classifyPtPage(html, PT_URL), null, name);
  });

  it('the ordinary layout with no Avisos section is calm', () => {
    assert.equal(classifyPtPage(ptPage(PT_HEAD + PT_APP), PT_URL)?.kind, 'calm');
  });

  it('an Avisos section is returned as text, without the sections around it', () => {
    const v = classifyPtPage(ptPage(`${PT_HEAD}<p>Avisos</p><p>Desaconselham-se todas as viagens.</p>${PT_APP}`), PT_URL);
    assert.equal(v?.kind, 'avisos');
    assert.equal(v?.kind === 'avisos' ? v.avisosText : '', 'Desaconselham-se todas as viagens.');
  });

  it("a stub, a different layout or another country's page is null", () => {
    assert.equal(classifyPtPage(ptPage('<p>Ver Israel e Territórios Palestinianos Ocupados</p>'), PT_URL), null);
    assert.equal(classifyPtPage(ptPage(`${PT_HEAD}<div>Informação geral. Desaconselha-se o alojamento no centro.</div>`), PT_URL), null);
    assert.equal(classifyPtPage(ptPage(PT_HEAD + PT_APP, PT_URL.replace('italia', 'franca')), PT_URL), null);
  });
});

// --- United Kingdom --------------------------------------------------------------------

const ukDoc = (slug: string, alertStatus: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  document_type: 'travel_advice',
  schema_name: 'travel_advice',
  base_path: `/foreign-travel-advice/${slug}`,
  title: 'France travel advice',
  details: { alert_status: alertStatus, parts: [{ slug: 'warnings-and-insurance', body: '<p>Check your insurance.</p>' }] },
  ...extra,
});

describe('United Kingdom: parseUkResponse', () => {
  it('a recognised document with an empty alert_status is level 1', () => {
    assert.deepEqual(parseUkResponse(ukDoc('france', []), ['France'], 'france'), { level: 1, text: 'No advice against travel' });
  });

  it('a recognised document keeps its status level', () => {
    assert.equal(parseUkResponse(ukDoc('yemen', ['avoid_all_travel_to_whole_country']), ['Yemen'], 'yemen')?.level, 4);
  });

  it('valid JSON that is not this travel-advice document is null', () => {
    const cases: Record<string, unknown> = {
      'empty object': {},
      'error envelope': { error: 'not found' },
      array: [],
      string: 'ok',
      null: null,
      'another content type': ukDoc('france', [], { document_type: 'mainstream_browse_page', schema_name: 'mainstream_browse_page' }),
      'the index': { document_type: 'travel_advice_index', schema_name: 'travel_advice_index', base_path: '/foreign-travel-advice', details: {} },
      "another country's document": ukDoc('spain', []),
      'no alert_status': { ...ukDoc('france', []), details: { parts: [{ slug: 'warnings-and-insurance' }] } },
      'alert_status not an array': ukDoc('france', 'none'),
      'no warnings part': { ...ukDoc('france', []), details: { alert_status: [], parts: [{ slug: 'health' }] } },
    };
    for (const [name, doc] of Object.entries(cases)) assert.equal(parseUkResponse(doc, ['France'], 'france'), null, name);
  });

  it('a status value outside the four known ones is null, not level 1', () => {
    assert.equal(parseUkResponse(ukDoc('france', ['some_new_status']), ['France'], 'france'), null);
  });

  it('isUkTravelAdviceDocument checks the requested slug', () => {
    assert.equal(isUkTravelAdviceDocument(ukDoc('france', []), 'france'), true);
    assert.equal(isUkTravelAdviceDocument(ukDoc('france', []), 'spain'), false);
  });
});

// --- Sweden ----------------------------------------------------------------------------

describe('Sweden: normalizeSeLevel', () => {
  it('no advice wording is null, never level 1', () => {
    assert.equal(normalizeSeLevel('Frankrike'), null);
    assert.equal(normalizeSeLevel(''), null);
  });
  it('advice wording keeps its level', () => {
    assert.equal(normalizeSeLevel('UD avråder alla resor till Jemen'), 4);
    assert.equal(normalizeSeLevel('UD avråder resor till delar av landet'), 3);
  });
});

const SE_URL = 'https://www.regeringen.se/ud-avrader/venezuela---avradan/';
const sePage = (title: string, body: string, url = SE_URL): string =>
  `<html><head><link rel="canonical" href="${url}"></head><body><main><h1>${title}</h1>${body}` +
  '<h2>Nivåer av avrådan</h2><p>Icke nödvändiga resor – UD avråder från turist- och besöksresor.</p>' +
  '<p>Alla resor – UD avråder från turist- och besöksresor, arbetsresor och alla andra typer av resor.</p></main></body></html>';

describe('Sweden: index and country pages (regeringen.se/ud-avrader)', () => {
  it('the index yields the country links; any other page yields none', () => {
    const index =
      `<html><head><link rel="canonical" href="${SE_INDEX_URL}"></head><body><main><h1>UD avråder</h1><ul>` +
      '<li><a href="/ud-avrader/vad-innebar-avradan/">Vad innebär avrådan – frågor och svar</a></li>' +
      '<li><a href="/ud-avrader/afghanistan-avradan/">Afghanistan - avrådan</a></li>' +
      '<li><a href="/ud-avrader/ghana--avradan/">Ghana – avrådan</a></li></ul></main></body></html>';
    assert.deepEqual(parseSeIndex(index), [
      { name: 'Afghanistan', url: 'https://www.regeringen.se/ud-avrader/afghanistan-avradan/' },
      { name: 'Ghana', url: 'https://www.regeringen.se/ud-avrader/ghana--avradan/' },
    ]);
    for (const [name, html] of Object.entries(GARBAGE)) assert.deepEqual(parseSeIndex(html), [], name);
    assert.deepEqual(parseSeIndex(index.replace(SE_INDEX_URL, 'https://www.regeringen.se/')), []);
  });

  it('garbage, another country, or a page with only the explainer is null', () => {
    for (const [name, html] of Object.entries(GARBAGE)) assert.equal(classifySePage(html, SE_URL, 'Venezuela'), null, name);
    const page = sePage('Venezuela - avrådan', '<p>Utrikesdepartementet avråder från alla resor till Venezuela.</p>');
    assert.equal(classifySePage(page, SE_URL, 'Venezuela'), 4);
    assert.equal(classifySePage(page, SE_URL, 'Colombia'), null);
    assert.equal(classifySePage(page, SE_URL.replace('venezuela', 'colombia'), 'Venezuela'), null);
    assert.equal(classifySePage(sePage('Venezuela - avrådan', '<p>Reseinformation från ambassaden.</p>'), SE_URL, 'Venezuela'), null);
  });

  it('whole-country, rest-of-country and regional advice (live wording of 2026-12-19)', () => {
    const v = (text: string, name: string) => seAdviceLevel(text, [name]);
    assert.equal(v('UD avråder från alla resor till Iran och uppmanar svenskar i Iran att lämna landet.', 'Iran'), 4);
    assert.equal(v('Utrikesdepartementet avråder fortfarande från alla resor till hela landet.', 'Libyen'), 4);
    assert.equal(v('Utrikesdepartementet avråder från icke nödvändiga resor Kuwait.', 'Kuwait'), 3);
    assert.equal(v('Utrikesdepartementet avråder från alla resor till provinsen Chapare.', 'Bolivia'), 2);
    assert.equal(
      v('Utrikesdepartementet avråder från alla resor i Venezuela inom 20 km från gränsen till Colombia. ' +
        'Vidare avråder Utrikesdepartementet från icke-nödvändiga resor till övriga Venezuela.', 'Venezuela'),
      3,
    );
    assert.equal(
      v('UD avråder från icke nödvändiga resor till följande regioner: Lviv. Utrikesdepartementet avråder från alla resor till övriga delar av Ukraina.', 'Ukraina'),
      4,
    );
    assert.equal(v('UD avråder från alla resor till Saudiarabiens gränsområde mot Jemen.', 'Saudiarabien'), 2);
    assert.equal(v('Utrikesdepartementet avråder inte från resor till huvudstaden.', 'Etiopien'), null);
  });

  it('superseded advice kept on the page is not read', () => {
    const page = sePage(
      'Venezuela - avrådan',
      '<p>Utrikesdepartementet avråder från icke nödvändiga resor till Venezuela.</p>' +
        '<h2>Föregående avrådan för Venezuela</h2><p>UD avråder från alla resor till Venezuela.</p>',
    );
    assert.equal(classifySePage(page, SE_URL, 'Venezuela'), 3);
  });
});

// --- China and Finland: no level wording is null -------------------------------------------

describe('China: normalizeCnLevel', () => {
  it('text with no level wording is null, never level 1', () => {
    assert.equal(normalizeCnLevel('关于近期航班的通知'), null);
    assert.equal(normalizeCnLevel(''), null);
  });
  it('each level phrase gives its level', () => {
    assert.equal(normalizeCnLevel('提醒：暂勿前往某地区'), 4);
    assert.equal(normalizeCnLevel('谨慎前往某地区'), 3);
    assert.equal(normalizeCnLevel('注意安全，某地区'), 2);
  });
});

describe('Finland: normalizeFiLevel', () => {
  it('text with no level wording is null, never level 1', () => {
    assert.equal(normalizeFiLevel('Matkustustiedotteet ajantasalla'), null);
    assert.equal(normalizeFiLevel(''), null);
  });
  it('each level phrase gives its level', () => {
    assert.equal(normalizeFiLevel('Valta kaikkea matkustamista'), 4);
    assert.equal(normalizeFiLevel('Valta tarpeetonta matkustamista'), 3);
    assert.equal(normalizeFiLevel('Noudata erityistä varovaisuutta'), 2);
  });
  it('the normal-caution phrase is level 1, in Finnish or English', () => {
    assert.equal(normalizeFiLevel('Noudata tavanomaista varovaisuutta'), 1);
    assert.equal(normalizeFiLevel('Exercise normal caution'), 1);
    assert.equal(normalizeFiLevel('Exercise normal precautions'), 1);
  });
});
