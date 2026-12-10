#!/usr/bin/env node
// Milestone 1: generate data/history-corrections.json — the reviewed,
// source-attributed corrections manifest for the eight recovered seasons
// (1934-35, 1946-47, 1947-48, 1952-53, 1965-66, 1982-83, 1991-92, 2001-02).
//
// Every definition below is validated against the pinned raw CSV before the
// manifest is written: each must resolve to exactly one original row (or, for
// additions, to no existing row). The generator is deterministic; re-running it
// must reproduce the committed manifest byte-for-byte (asserted by tests).
//
// Sources: multiple websites agreeing does NOT demonstrate independence of
// their upstream data. Each registry entry therefore records its own nature
// (primary transcription, aggregation, club archive, independent transcription
// of a printed almanac, user-verified-but-not-machine-retrievable).

const fs = require('fs');
const path = require('path');
const { parseCsv, loadRawCsv, PINNED_RAW_INPUT } = require('./build-history.cjs');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'data', 'history-corrections.json');

const RETRIEVED = '2026-12-06';
// The Adamoli archive and Almanacco Giallorosso confirmations were retrieved
// one day later than the RSSSF/Transfermarkt batch (documented in the M3
// proposals); they carry their own date rather than the shared constant.
const RETRIEVED_ALMANAC = '2026-12-07';

const SOURCES = {
  'rsssf-1934-35': { name: 'RSSSF — Italy 1934/35 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital35.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1946-47': { name: 'RSSSF — Italy 1946/47 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital46.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1947-48': { name: 'RSSSF — Italy 1947/48 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital48.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1952-53': { name: 'RSSSF — Italy 1952/53 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital53.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1965-66': { name: 'RSSSF — Italy 1965/66 championship (retrieved via Internet Archive snapshot)',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://web.archive.org/web/20110921040637/http://www.rsssf.com/tablesi/ital66.html',
    retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1982-83': { name: 'RSSSF — Italy 1982/83 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital83.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-1991-92': { name: 'RSSSF — Italy 1991/92 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital92.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'rsssf-2001-02': { name: 'RSSSF — Italy 2001/02 championship',
    'class': 'historical compilation (independent transcription of contemporary primary records; not a contemporary source itself)',
    url: 'https://www.rsssf.org/tablesi/ital02.html', retrieved: RETRIEVED,
    attribution: 'RSSSF (reproduction with acknowledgement is explicitly permitted)' },
  'tm-1934-35': { name: 'Transfermarkt — Serie A 1934/35 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1934',
    retrieved: RETRIEVED,
    attribution: 'Transfermarkt — verification only, nothing redistributed. Shares some defects with engsoccerdata; treated as an aggregation, not an independent transcription' },
  'tm-1946-47': { name: 'Transfermarkt — Serie A 1946/47 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1946',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
  'tm-1947-48': { name: 'Transfermarkt — Serie A 1947/48 matchday schedule (42 matchdays with per-fixture dates)',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1947',
    retrieved: RETRIEVED,
    attribution: 'Transfermarkt — verification only. Per-fixture dates used for the make-up round and the Saturday fixture of matchday 2; one date cell (1947-11-09) is a Transfermarkt typo' },
  'tm-1952-53': { name: 'Transfermarkt — Serie A 1952/53 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1952',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
  'tm-1965-66': { name: 'Transfermarkt — Serie A 1965/66 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1965',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
  'tm-1982-83': { name: 'Transfermarkt — Serie A 1982/83 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1982',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
  'tm-1991-92': { name: 'Transfermarkt — Serie A 1991/92 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/1991',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
  'tm-2001-02': { name: 'Transfermarkt — Serie A 2001/02 matchday schedule',
    'class': 'commercial aggregator (upstream may be shared with other databases; per-fixture dates used where no independent source contradicts)',
    url: 'https://www.transfermarkt.com/serie-a/gesamtspielplan/wettbewerb/IT1/saison_id/2001',
    retrieved: RETRIEVED, attribution: 'Transfermarkt — verification only (see tm-1934-35 note)' },
};

Object.assign(SOURCES, {
  'betexplorer-1965-66': { name: 'BetExplorer — Serie A 1965/66 results',
    'class': 'odds-archive aggregator (shared upstream risk acknowledged)',
    url: 'https://www.betexplorer.com/soccer/italy/serie-a-1965-1966/results/',
    retrieved: RETRIEVED, attribution: 'BetExplorer — odds-archive aggregation; internally consistent for this season' },
  'betexplorer-1982-83': { name: 'BetExplorer — Serie A 1982/83 results',
    'class': 'odds-archive aggregator (shared upstream risk acknowledged)',
    url: 'https://www.betexplorer.com/soccer/italy/serie-a-1982-1983/results/',
    retrieved: RETRIEVED,
    attribution: 'BetExplorer — odds-archive aggregation; internally inconsistent for this season (clubs appearing twice on a date), therefore NOT used as evidence' },
  'betexplorer-1991-92': { name: 'BetExplorer — Serie A 1991/92 results',
    'class': 'odds-archive aggregator (shared upstream risk acknowledged)',
    url: 'https://www.betexplorer.com/soccer/italy/serie-a-1991-1992/results/',
    retrieved: RETRIEVED,
    attribution: 'BetExplorer — odds-archive aggregation; agrees with Transfermarkt on the disputed round ordering (shared upstream cannot be excluded)' },
  'weltfussball-1982-83': { name: 'weltfussball.de — Serie A 1982/83 schedule',
    'class': 'aggregator (not machine-retrievable here; not used as evidence)',
    url: 'https://www.weltfussball.de/alle_spiele/ita-serie-a-1982-1983/',
    retrieved: RETRIEVED,
    attribution: 'weltfussball.de — automated retrieval failed (HTTP 403) in this environment; not used as evidence' },
  'weltfussball-1991-92': { name: 'weltfussball.de — Serie A 1991/92 schedule',
    'class': 'aggregator (not machine-retrievable here; not used as evidence)',
    url: 'https://www.weltfussball.de/alle_spiele/ita-serie-a-1991-1992/',
    retrieved: RETRIEVED,
    attribution: 'weltfussball.de — automated retrieval failed (HTTP 403) in this environment; not used as evidence' },
  'wiki-1952-53': { name: 'Wikipedia — 1952–53 Serie A (results grid)',
    'class': 'independent transcription of the printed almanac record (community encyclopedia; CC BY-SA)',
    url: 'https://en.wikipedia.org/wiki/1952%E2%80%9353_Serie_A', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA) — results grid is an independent transcription of the printed almanac record; used to disambiguate home/away where Transfermarkt shares the engsoccerdata defect' },
  'wiki-1965-66': { name: 'Wikipedia — 1965–66 Serie A (results grid)',
    'class': 'independent transcription of the printed almanac record (community encyclopedia; CC BY-SA)',
    url: 'https://en.wikipedia.org/wiki/1965%E2%80%9366_Serie_A', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA) — results grid is an independent transcription of the printed almanac record' },
  'fbref-1991-92': { name: 'FBref — 1991–92 Serie A scores and fixtures',
    'class': 'aggregator (StatsBomb-sourced schedule; not machine-retrievable here; externally corroborated, project-owner supplied - not independently retrieved by the implementing agent)',
    url: 'https://fbref.com/en/comps/11/1991-1992/schedule/1991-1992-Serie-A-M-Scores-and-Fixtures',
    retrieved: RETRIEVED,
    attribution: 'FBref (StatsBomb) — automated retrieval blocked (HTTP 403); externally corroborated, project-owner supplied - not independently retrieved by the implementing agent - for the dates: Fiorentina 1-2 Foggia and Juventus 1-1 Milan on 1991-09-15, Roma 0-0 Genoa and Sampdoria 4-0 Inter on 1991-09-22' },
  'inter-it-cesena': { name: 'Inter official website — Inter-Cesena match centre (20 March 1983)',
    'class': 'official club record (FC Internazionale Milano)',
    url: 'https://www.inter.it/it/match_center/1765/inter-cesena', retrieved: RETRIEVED,
    attribution: 'FC Internazionale Milano — official club record. Externally corroborated, project-owner supplied - not independently retrieved by the implementing agent; the page is JS-rendered so automated retrieval in this environment could not confirm the 1983 content' },
  'inter-it-genoa': { name: 'Inter official website — Genoa-Inter match centre (27 March 1983)',
    'class': 'official club record (FC Internazionale Milano)',
    url: 'https://www.inter.it/it/match_center/4713', retrieved: RETRIEVED,
    attribution: 'FC Internazionale Milano — official club record. Externally corroborated, project-owner supplied - not independently retrieved by the implementing agent; same JS-rendering caveat as inter-it-cesena' },
  'bdfutbol-1982-83': { name: 'BDFutbol — Genoa 2-3 Inter, 27/03/1983 (matchday 25)',
    'class': 'independent historical statistical archive',
    url: 'https://www.bdfutbol.com/p/p.php?id=653299', retrieved: RETRIEVED,
    attribution: 'BDFutbol — independent statistical archive; content confirmed by automated retrieval ("Genoa - Inter (2 - 3) 27/03/1983")' },
  'inter-calcio-1982-83': { name: 'inter-calcio.it (independent fan-maintained archive) — all Inter-Genoa matches',
    'class': 'independent historical archive (fan-maintained compilation of Inter match records; NOT an official club source)',
    url: 'https://www.inter-calcio.it/archivio_partite_inter_genoa.html', retrieved: RETRIEVED,
    attribution: 'inter-calcio.it — independent historical archive, NOT affiliated with FC Internazionale; content confirmed by automated retrieval ("27-03-1983 Genoa-Inter 2-3")' },
  'fondazionegenoa-1982-83': { name: 'Fondazione Genoa — all previous Genoa-Inter matches (PDF)',
    'class': 'official club-foundation archive (Fondazione Genoa)',
    url: 'https://www.fondazionegenoa.com/wp-content/uploads/2021/02/Tutti-i-precedenti-tra-il-Genoa-e-lInternazionale.pdf',
    retrieved: RETRIEVED,
    attribution: 'Fondazione Genoa — club foundation archive; automated retrieval blocked (HTTP 403); externally corroborated, project-owner supplied - not independently retrieved by the implementing agent' },
  'storiadelcagliari-1965-66': { name: 'storiadelcagliari.it — Cagliari-Bologna 1-3, stadio Amsicora, Sunday 23 January 1966 (matchday 18; lineups, scorers and referee)',
    'class': 'specialist historical archive (detailed match reports transcribed from contemporary primary sources)',
    url: 'https://www.storiadelcagliari.it/1965-1966/campionato/serie-a/diciottesima-giornata/cagliari-bologna.php',
    retrieved: RETRIEVED,
    attribution: 'storiadelcagliari.it — specialist Cagliari historical archive; content confirmed by automated retrieval' },
  'solosalerno-1947-48': { name: 'solosalerno.it — Salernitana history: Salernitana-Lazio 2-0, 20 September 1947 (played on a Saturday to avoid Salerno\u2019s patron-saint celebrations)',
    'class': 'specialist historical article (transcribed from published club history, Carella 1989)',
    url: 'https://www.solosalerno.it/2024/04/22/le-partite-della-nostra-storia-gli-anni-40/amp/',
    retrieved: RETRIEVED,
    attribution: 'solosalerno.it — specialist Salernitana historical article (citing Carella, "Salernitana 1919/1989", Boccia Editore 1989); content confirmed by automated retrieval' },
  'salernitananews-1947-48': { name: 'salernitananews.it — Salernitana-Lazio head-to-head record',
    'class': 'specialist historical article (local-news compilation)',
    url: 'https://salernitananews.it/quattro-precedenti-ufficiali-a-salerno-lazio-vittoriosa-solo-in-coppa-italia-al-vestuti/',
    retrieved: RETRIEVED, attribution: 'salernitananews.it — local-news historical article; corroborates the 20 September 1947 date' },
  'wiki-salernitana-1947-48': { name: 'Wikipedia (it) — US Salernitana 1947-1948 season',
    'class': 'independent transcription of the printed almanac record (community encyclopedia; CC BY-SA)',
    url: 'https://it.wikipedia.org/wiki/Unione_Sportiva_Salernitana_1947-1948', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA) — corroborates the 20 September 1947 date' },
  'bdfutbol-1947-48': { name: 'BDFutbol — complete 1947-48 Serie A calendar (420 fixtures with per-fixture dates)',
    'class': 'independent historical statistical archive; content confirmed by automated retrieval (full calendar parsed)',
    url: 'https://www.bdfutbol.com/t/tita1947-48.html', retrieved: RETRIEVED,
    attribution: 'BDFutbol — per-fixture dates used for the 1947-48 chronology validation' },
  'calcio-seriea-1947-48': { name: 'Calcio-SerieA.net — Lucchese 1947-48 penalties page (matchday 16, 06/01/48, Sampdoria 2-1, Ugo Conti penalty at 31 minutes)',
    'class': 'historical statistics archive (per-match detail; upstream independence from other databases not established)',
    url: 'http://calcio-seriea.net/rigori/1947/269/', retrieved: RETRIEVED,
    attribution: 'Calcio-SerieA.net — corroborates the 6 January 1948 date of Lucchese-Sampdoria' },
  'wikipedia-seriea-1947-48': { name: 'Wikipedia (it) — Serie A 1947-1948 (scheduling context: national-team breaks 9 Nov, 14 Dec 1947, 4 Apr, 16 May 1948; midweek rounds 1 Jan, 6 May, 27 May 1948; general election 18 April 1948)',
    'class': 'independent transcription (community encyclopedia; CC BY-SA)',
    url: 'https://it.wikipedia.org/wiki/Serie_A_1947-1948', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA)' },
  'wiki-genoa-1947-48': { name: 'Wikipedia (it) — Genoa Cricket and Football Club 1947-1948 season',
    'class': 'independent transcription (community encyclopedia; CC BY-SA)',
    url: 'https://it.wikipedia.org/wiki/Genoa_Cricket_and_Football_Club_1947-1948', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA) — "Salerno 9 novembre 1947, 15a giornata - anticipo"' },
  'wiki-vicenza-1947-48': { name: 'Wikipedia (it) — Associazione Calcio Vicenza 1947-1948 season',
    'class': 'independent transcription (community encyclopedia; CC BY-SA)',
    url: 'https://it.wikipedia.org/wiki/Associazione_Calcio_Vicenza_1947-1948', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA) — "Bologna 17 aprile 1948, 30a giornata - anticipo"' },
  'wiki-bologna-1947-48': { name: 'Wikipedia (it) — Bologna Football Club 1947-1948 season',
    'class': 'independent transcription (community encyclopedia; CC BY-SA)',
    url: 'https://it.wikipedia.org/wiki/Bologna_Football_Club_1947-1948', retrieved: RETRIEVED,
    attribution: 'Wikipedia (CC BY-SA)' },
  'inter-it-794': { name: 'Inter official website — Inter-Livorno match centre (states 17 April 1948)',
    'class': 'official club record (FC Internazionale Milano); page is JS-rendered so automated retrieval could not confirm the 1948 content',
    url: 'https://www.inter.it/it/match_center/794', retrieved: RETRIEVED,
    attribution: 'FC Internazionale Milano — recorded as a documented disagreement with the approved 15 April date' },
  'inter-calcio-1947-48': { name: 'inter-calcio.it (independent fan-maintained archive) — 1947-48 championship archive (states "17-04-1948 Inter-Livorno 1-0")',
    'class': 'independent historical archive (fan-maintained compilation; NOT an official club source); content confirmed by automated retrieval',
    url: 'https://inter-calcio.it/archivio_storico_campionato1947_1948.html', retrieved: RETRIEVED,
    attribution: 'inter-calcio.it — recorded as a documented disagreement with the approved 15 April date' },
  'bolognafc-1947-48': { name: "Bologna FC official archive — 1947-48 season (states 'Bologna, 15 aprile 1948 BOLOGNA-VICENZA 2-1')",
    'class': 'official club record (Bologna FC 1909); content confirmed by automated retrieval; the same entry mislabels the matchday (29th instead of 30th)',
    url: 'https://www.bolognafc.it/storico-stagione/1947-48/', retrieved: RETRIEVED,
    attribution: 'Bologna FC 1909 — recorded as a documented disagreement with the approved 17 April date' },
  'lanuovastampa-1948-04-16': { name: 'La Nuova Stampa, issue of 16 April 1948 (citation: result of Inter-Livorno reported)',
    'class': 'contemporary primary source (newspaper) - CITATION ONLY: the scan could not be inspected in this environment and has NOT been directly verified',
    url: 'https://www.archiviolastampa.it/component/option%2Ccom_lastampa/task%2Csearch/mod%2Clibera/action%2Cviewer/Itemid%2C3/page%2C4/articleid%2C0010_01_1948_0083_0004_24563304/',
    retrieved: RETRIEVED,
    attribution: 'La Nuova Stampa via Archivio La Stampa - a result printed on 16 April 1948 implies play on or before 15 April; treated as supporting, not independently verified, evidence' },
  'almanaccogiallorosso-1934-35': { name: 'Almanacco Giallorosso - AS Roma 1934-35 championship record (Alessandria-Roma 1-6, 6 January 1935)',
    'class': 'specialist historical archive (single-club almanac; upstream independence from other databases not established); content confirmed by automated retrieval',
    url: 'https://www.almanaccogiallorosso.it/1934-1935/Campionato/Campionato3435.html',
    retrieved: RETRIEVED_ALMANAC,
    attribution: 'Almanacco Giallorosso - corroborates the 1-6 score of Alessandria-Roma' },
  'adamoli-1934-35': { name: 'Adamoli archive - Serie A 1934-35, giornata 11 results (6 gennaio 1935: Alessandria-Roma 1-6; post-matchday-11 table: Roma 16 pts, Alessandria 10 pts)',
    'class': 'independent historical statistical archive (private almanac compilation); content confirmed by automated retrieval',
    url: 'https://www.adamoli.org/almanacco/serie-a-1934-1935-giornata-11.html',
    retrieved: RETRIEVED_ALMANAC,
    attribution: 'Adamoli archive - corroborates the 1-6 score, the 6 January 1935 date, matchday 11 and the intermediate standings' },
  'bdfutbol-1934-35-match': { name: 'BDFutbol - Alessandria-Roma match page, 06/01/1935 (1-6; lineups, referee, stadium, seven goals)',
    'class': 'independent historical statistical archive; automated retrieval BLOCKED (HTTP 403 on match pages) - externally corroborated, project-owner supplied; NOT independently retrieved by the implementing agent',
    url: 'https://www.bdfutbol.com/es/p/p.php?id=556540',
    retrieved: RETRIEVED,
    attribution: 'BDFutbol - confirms the 1-6 result, date, matchday, lineups, referee, stadium and scorers (project-owner verification; no automated retrieval)' },
});

// 1934-35: approved score correction (2026-12-06). engsoccerdata records
// Alessandria-Roma 1-1; four independent sources agree on 1-6 (RSSSF with
// internally consistent scorers, Transfermarkt, Almanacco Giallorosso, Adamoli;
// the BDFutbol match page additionally confirms lineups, referee, stadium and
// seven goals but blocks automated retrieval with HTTP 403). Affects only the
// away-goals field of the uniquely identified record; date, home, away and hg
// are unchanged.
const SCORE_CORRECTIONS_1934 = [
  ['1935-01-06', 'US Alessandria 1912', 'AS Roma', 1, 1, 6],
];

// 1934-35: eight fixtures of the 10/02/1935 round were played on 14/02/1935
// (RSSSF round header "14-02-1935"; Transfermarkt agrees). engsoccerdata labels
// all sixteen fixtures of the two rounds with 1935-02-10.
const REDATE_1934 = {
  esDate: '1935-02-10', actual: '1935-02-14',
  fixtures: [
    ['Juventus', 'ACF Fiorentina'], ['Unione Triestina', 'Sampierdarenese'],
    ['AS Roma', 'Pro Vercelli'], ['US Livorno', 'Torino FC'],
    ['Bologna FC', 'SSC Napoli'], ['Inter', 'Lazio Roma'],
    ['US Alessandria 1912', 'Brescia Calcio'], ['US Palermo', 'AC Milan'],
  ],
};

// 1982-83: engsoccerdata labels all 16 fixtures of matchdays 24/25 with
// 1983-03-20. Approved ordering (Transfermarkt + club archives): the round
// containing Inter-Cesena was played on 20 March 1983; the round containing
// Genoa-Inter on 27 March 1983. RSSSF orders the two rounds the opposite way —
// the disagreement is recorded per fixture.
const REDATE_1982 = {
  esDate: '1983-03-20', actual: '1983-03-27',
  fixtures: [
    ['Genoa CFC', 'Inter'], ['Cagliari Calcio', 'Hellas Verona'],
    ['Udinese Calcio', 'AC Cesena'], ['Torino FC', 'Juventus'],
    ['US Catanzaro', 'Pisa SC'], ['Ascoli Calcio', 'SSC Napoli'],
    ['US Avellino', 'Sampdoria'], ['ACF Fiorentina', 'AS Roma'],
  ],
};

// 1991-92: engsoccerdata labels all 18 fixtures of matchdays 1/2 with
// 1991-09-15. Approved ordering (Transfermarkt + BetExplorer + FBref): the
// round with Fiorentina 1-2 Foggia was played on 15 September 1991; the round
// with Roma 0-0 Genoa on 22 September 1991 (RSSSF orders them the opposite way).
const REDATE_1991 = {
  esDate: '1991-09-15', actual: '1991-09-22',
  fixtures: [
    ['AS Roma', 'Genoa CFC'], ['Atalanta', 'Juventus'],
    ['Hellas Verona', 'AS Bari'], ['Torino FC', 'SSC Napoli'],
    ['Sampdoria', 'Inter'], ['Ascoli Calcio', 'Lazio Roma'],
    ['US Foggia', 'Cagliari Calcio'], ['AC Milan', 'ACF Fiorentina'],
    ['Parma AC', 'US Cremonese'],
  ],
};

// 2001-02: single re-dating; Brescia-Lecce was matchday 1, postponed from
// 16 September to 22 September 2001 (engsoccerdata uses the played date where
// the round is dated 2001-09-16).
const REDATE_2001 = {
  esDate: '2001-09-22', actual: '2001-09-16',
  fixtures: [['Brescia Calcio', 'US Lecce']],
};

// 1947-48: systematic re-dating of matchdays 22-38 except MD30 (engsoccerdata
// drifted +7 days from mid-February and scrambled the May/June labels; midweek
// rounds MD30 (Thu 15/04) and MD33 (Wed 06/05) included). MD30 is handled
// fixture-by-fixture below (election-week spread, approved 2026-12-06).
const REDATE_ROUNDS_1947 = [
  [22, '1948-02-22', '1948-02-15'], [23, '1948-02-29', '1948-02-22'],
  [24, '1948-03-07', '1948-02-29'], [25, '1948-03-14', '1948-03-07'],
  [26, '1948-03-21', '1948-03-14'], [27, '1948-03-28', '1948-03-21'],
  [28, '1948-04-08', '1948-03-28'], [29, '1948-04-15', '1948-04-11'],
  [31, '1948-05-02', '1948-04-25'], [32, '1948-05-09', '1948-05-02'],
  [33, '1948-05-23', '1948-05-06'], [34, '1948-05-27', '1948-05-09'],
  [35, '1948-05-30', '1948-05-23'], [36, '1948-06-06', '1948-05-27'],
  [37, '1948-05-13', '1948-05-30'], [38, '1948-06-20', '1948-06-06'],
];

// 1947-48 fixture-level re-dates approved on 2026-12-06 (M3 supplementary
// investigation). Each entry is relative to the ORIGINAL raw engsoccerdata
// record: [matchday, rawDate, actualDate, home, away]. Fixtures whose approved
// date equals the raw label (Juventus-Napoli and Roma-Lazio of MD30, both
// 1948-04-21) correctly receive NO entry.
const REDATE_FIXTURES_1947 = [
  [12, '1947-12-07', '1947-12-14', 'Atalanta', 'Lucchese'],
  [15, '1948-01-01', '1947-11-09', 'Salernitana Calcio 1919', 'Genoa CFC'],
  [16, '1948-01-04', '1948-01-06', 'Pro Patria', 'US Alessandria 1912'],
  [16, '1948-01-04', '1948-01-06', 'Lucchese', 'Sampdoria'],
  [20, '1948-02-01', '1948-04-04', 'US Alessandria 1912', 'Sampdoria'],
  [23, '1948-02-29', '1948-03-04', 'Bologna FC', 'Lucchese'],
  [23, '1948-02-29', '1948-03-11', 'Vicenza Calcio', 'US Alessandria 1912'],
  // MD30 (raw label 1948-04-21): election-week spread
  [30, '1948-04-21', '1948-04-15', 'Inter', 'US Livorno'],
  [30, '1948-04-21', '1948-04-17', 'Atalanta', 'AC Milan'],
  [30, '1948-04-21', '1948-04-17', 'Bologna FC', 'Vicenza Calcio'],
  [30, '1948-04-21', '1948-04-17', 'ACF Fiorentina', 'AS Bari'],
  [30, '1948-04-21', '1948-04-17', 'Lucchese', 'US Alessandria 1912'],
  [30, '1948-04-21', '1948-04-17', 'Salernitana Calcio 1919', 'Torino FC'],
  [30, '1948-04-21', '1948-04-17', 'Unione Triestina', 'Pro Patria'],
  [30, '1948-04-21', '1948-04-22', 'Sampdoria', 'Genoa CFC'],
];

// 1947-48 matchday 2: one fixture was played on Saturday 20/09/1947 (avoiding
// Salerno's patron-saint celebrations), the other nine on Sunday 21/09.
const REDATE_MD2_1947 = { esDate: '1947-09-21', actual: '1947-09-20',
  fixtures: [['Salernitana Calcio 1919', 'Lazio Roma']] };

// Home/away swaps. In every case the corrected fixture keeps its date. Scores
// are re-read as (home goals, away goals) after the swap.
const SWAPS = [
  { season: 1947, matchday: 7, date: '1947-10-26',
    original: ['US Alessandria 1912', 'SSC Napoli', 2, 1],
    corrected: ['SSC Napoli', 'US Alessandria 1912', 1, 2],
    sources: ['rsssf-1947-48', 'tm-1947-48'],
    explanation: 'engsoccerdata has Alessandria at home on 26/10/1947 and SSC Napoli at home on the return leg; both legs cannot have the same host. RSSSF and the Transfermarkt grid show Napoli-Alessandria 1-2 on 26/10/1947.' },
  { season: 1952, matchday: 29, date: '1953-05-03',
    original: ['Novara Calcio', 'Pro Patria', 3, 2],
    corrected: ['Pro Patria', 'Novara Calcio', 2, 3],
    sources: ['rsssf-1952-53', 'wiki-1952-53', 'tm-1952-53'],
    explanation: 'engsoccerdata has Novara at home for BOTH legs (21/12/1952 Novara-Pro Patria 2-2 and 03/05/1953 Novara-Pro Patria 3-2); structural impossibility. RSSSF shows the first leg correctly as Novara-Pro Patria 2-2 on 21/12/1952 (round header "14a GIORNATA 21 dic 1952") and the return leg as Pro Patria-Novara 2-3 on 03/05/1953 (round header "03 mag 1953"); the Wikipedia results grid agrees (match_PPA_NOV = 2-3). Only the 03/05/1953 record is corrected: Pro Patria 2-3 Novara. The 21/12/1952 record remains unchanged.',
    uncertainty: 'Structural completeness alone cannot identify which leg is misassigned (swapping either leg yields a valid double round-robin and identical final tables); the RSSSF round texts and the Wikipedia grid cell decide: Pro Patria hosted the 03/05/1953 fixture.' },
  { season: 1965, matchday: 9, date: '1965-11-21',
    original: ['Torino FC', 'Juventus', 0, 2],
    corrected: ['Juventus', 'Torino FC', 2, 0],
    sources: ['rsssf-1965-66', 'wiki-1965-66', 'tm-1965-66'],
    explanation: 'engsoccerdata has Torino at home on 21/11/1965 and Juventus at home on the return leg (03/04/1966); structural impossibility. RSSSF and the Wikipedia results grid show Juventus-Torino 2-0 on 21/11/1965. Transfermarkt shares the engsoccerdata defect.' },
  { season: 1965, matchday: 18, date: '1966-01-23',
    original: ['Bologna FC', 'Cagliari Calcio', 3, 1],
    corrected: ['Cagliari Calcio', 'Bologna FC', 1, 3],
    sources: ['rsssf-1965-66', 'wiki-1965-66', 'storiadelcagliari-1965-66', 'tm-1965-66'],
    explanation: 'engsoccerdata has Bologna at home with a 3-1 win; RSSSF, the Wikipedia results grid and the storiadelcagliari.it match report (lineups, scorers, referee) show Cagliari-Bologna 1-3 at the Amsicora stadium on Sunday 23 January 1966. The date is retained.',
    uncertainty: 'A Transfermarkt matchday hint suggests a midweek date for this fixture; no independent confirmation was found. The date is kept as 1966-01-23 (three concordant sources) and the Transfermarkt contradiction is recorded here.' },
];

// 1946-47: the ten-fixture make-up round played on 06/07/1947 (completing the
// three-phase 1946-47 championship) was misfiled by engsoccerdata into season
// 1947 (1947-48), where its two non-participating clubs create phantom roster
// entries. Corrected to season 1946, date 1947-07-06.
const RESEASON_1946 = [
  ['AC Milan', 'SSC Napoli', 4, 2], ['Unione Triestina', 'AC Venezia', 2, 0],
  ['Sampdoria', 'Inter', 1, 5], ['Vicenza Calcio', 'US Livorno', 5, 2],
  ['Modena FC', 'Torino FC', 2, 4], ['Brescia Calcio', 'Atalanta', 4, 1],
  ['Bologna FC', 'ACF Fiorentina', 1, 1], ['AS Bari', 'Genoa CFC', 2, 0],
  ['AS Roma', 'US Alessandria 1912', 0, 2], ['Juventus', 'Lazio Roma', 3, 3],
];

// 1947-48: the 40 fixtures of matchdays 39-42 (13/06, 20/06, 27/06, 04/07/1948)
// are absent from engsoccerdata. Recovered from the RSSSF season table and
// cross-checked against the Transfermarkt schedule (scores agree on every
// fixture).
const ADDITIONS_1947 = [
  ['1948-06-13', 'Genoa CFC', 'Torino FC', 1, 2],
  ['1948-06-13', 'Juventus', 'Salernitana Calcio 1919', 2, 0],
  ['1948-06-13', 'Vicenza Calcio', 'Lucchese', 1, 3],
  ['1948-06-13', 'AS Roma', 'Unione Triestina', 1, 3],
  ['1948-06-13', 'Pro Patria', 'Modena FC', 0, 1],
  ['1948-06-13', 'US Livorno', 'Sampdoria', 1, 1],
  ['1948-06-13', 'Bologna FC', 'AS Bari', 0, 0],
  ['1948-06-13', 'Atalanta', 'ACF Fiorentina', 1, 0],
  ['1948-06-13', 'US Alessandria 1912', 'Lazio Roma', 2, 2],
  ['1948-06-13', 'AC Milan', 'SSC Napoli', 3, 0],
  ['1948-06-20', 'Salernitana Calcio 1919', 'Bologna FC', 2, 0],
  ['1948-06-20', 'Inter', 'SSC Napoli', 1, 0],
  ['1948-06-20', 'Lucchese', 'AS Roma', 2, 2],
  ['1948-06-20', 'Lazio Roma', 'ACF Fiorentina', 5, 0],
  ['1948-06-20', 'Vicenza Calcio', 'Pro Patria', 1, 0],
  ['1948-06-20', 'Torino FC', 'AC Milan', 2, 1],
  ['1948-06-20', 'Modena FC', 'Sampdoria', 1, 1],
  ['1948-06-20', 'US Livorno', 'Atalanta', 2, 0],
  ['1948-06-20', 'Genoa CFC', 'Unione Triestina', 2, 1],
  ['1948-06-20', 'AS Bari', 'Juventus', 2, 1],
  ['1948-06-27', 'Pro Patria', 'Atalanta', 2, 0],
  ['1948-06-27', 'AS Roma', 'Salernitana Calcio 1919', 1, 0],
  ['1948-06-27', 'SSC Napoli', 'Lucchese', 5, 0],
  ['1948-06-27', 'Unione Triestina', 'Inter', 4, 3],
  ['1948-06-27', 'Torino FC', 'Modena FC', 5, 2],
  ['1948-06-27', 'Sampdoria', 'US Alessandria 1912', 4, 0],
  ['1948-06-27', 'AC Milan', 'Vicenza Calcio', 3, 2],
  ['1948-06-27', 'ACF Fiorentina', 'Genoa CFC', 4, 0],
  ['1948-06-27', 'Bologna FC', 'Juventus', 1, 1],
  ['1948-06-27', 'AS Bari', 'US Livorno', 3, 0],
  ['1948-07-04', 'Lucchese', 'US Livorno', 2, 2],
  ['1948-07-04', 'Salernitana Calcio 1919', 'Inter', 1, 0],
  ['1948-07-04', 'Juventus', 'Pro Patria', 0, 4],
  ['1948-07-04', 'Genoa CFC', 'Bologna FC', 7, 2],
  ['1948-07-04', 'Modena FC', 'AS Roma', 3, 0],
  ['1948-07-04', 'AC Milan', 'US Alessandria 1912', 1, 3],
  ['1948-07-04', 'Vicenza Calcio', 'ACF Fiorentina', 1, 2],
  ['1948-07-04', 'SSC Napoli', 'AS Bari', 1, 0],
  ['1948-07-04', 'Lazio Roma', 'Sampdoria', 3, 3],
  ['1948-07-04', 'Atalanta', 'Unione Triestina', 3, 1],
];

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

const TEAM_DISPLAY = require('./build-history.cjs').TEAM_DISPLAY;
const { deriveCounts, applyCorrections } = require('./history-corrections.cjs');

const EXPLAIN = {
  1934: 'engsoccerdata dates all sixteen fixtures of the double round of 10 and 14 February 1935 as 1935-02-10. RSSSF (round header "14-02-1935") and Transfermarkt agree these eight fixtures belong to 14 February 1935.',
  1982: 'engsoccerdata labels all sixteen fixtures of matchdays 24/25 with 1983-03-20. The approved ordering (Transfermarkt; Inter official records: Inter-Cesena 3-1 on 20/03/1983, Genoa-Inter 2-3 on 27/03/1983; BDFutbol; inter-calcio.it; Fondazione Genoa) places this round on 27 March 1983. RSSSF orders the two rounds the opposite way; the disagreement is recorded and the club-specific evidence decides.',
  1991: 'engsoccerdata labels all eighteen fixtures of matchdays 1/2 with 1991-09-15. The approved ordering (Transfermarkt + BetExplorer + FBref) places this round on 22 September 1991. RSSSF orders the two rounds the opposite way; the disagreement is recorded.',
  2001: 'Brescia-Lecce (matchday 1) was postponed from 16 to 22 September 2001; engsoccerdata keeps the played date where RSSSF and Transfermarkt date the round 2001-09-16.',
};

const rows = parseCsv(loadRawCsv());
const corrections = [];

function findRow(season, date, home, away) {
  const m = rows.filter((r) => r.season === season && r.date === date &&
    r.home === home && r.away === away);
  if (m.length !== 1) {
    throw new Error(`definition matched ${m.length} rows: ${season} ${date} ${home} v ${away}`);
  }
  return m[0];
}

function redateSet(def) {
  for (const [home, away] of def.fixtures) {
    const row = findRow(def.season, def.esDate, home, away);
    corrections.push({
      type: 'redate', season: def.season, matchday: def.matchday,
      original: { season: def.season, date: def.esDate, home, away, hg: row.hg, vg: row.vg },
      corrected: { season: def.season, date: def.actual, home, away, hg: row.hg, vg: row.vg },
      explanation: def.explanation, sources: def.sources,
    });
  }
}

redateSet({ season: 1934, ...REDATE_1934,
  sources: ['rsssf-1934-35', 'tm-1934-35'], explanation: EXPLAIN[1934] });

// 1934-35 approved score correction (2026-12-06): Alessandria-Roma 1-1 -> 1-6.
// Only the away-goals field of the uniquely identified original record changes;
// date, home, away and hg are identical (validated by the correct-score type).
for (const [rawDate, home, away, hg, vgRaw, vgNew] of SCORE_CORRECTIONS_1934) {
  const row = findRow(1934, rawDate, home, away);
  corrections.push({
    type: 'correct-score', season: 1934,
    original: { season: 1934, date: rawDate, home, away, hg, vg: vgRaw },
    corrected: { season: 1934, date: rawDate, home, away, hg, vg: vgNew },
    explanation: 'Score correction approved by the project owner on 2026-12-06: ' +
      'engsoccerdata records Alessandria-Roma 1-1 on 6 January 1935 (matchday 11), ' +
      'but four independent sources agree on 1-6 - RSSSF (scorers internally ' +
      'consistent: 16\' Costantino, 20\' Gastaldi AL, 48\' Scopelli, 49\'/55\'/59\' ' +
      'Guaita, 68\' Frisoni I rig.), Transfermarkt (1:6), Almanacco Giallorosso ' +
      '(1934-35 championship record) and the Adamoli archive (giornata 11 results, ' +
      '6 gennaio 1935; post-matchday-11 table: Roma 16 pts, Alessandria 10 pts). ' +
      'The BDFutbol match page (p.php?id=556540) additionally documents lineups, ' +
      'referee, stadium and seven goals; automated retrieval is blocked (HTTP 403) ' +
      'and its content is externally corroborated (project-owner supplied), not independently retrieved by the implementing agent.',
    sources: ['rsssf-1934-35', 'tm-1934-35', 'almanaccogiallorosso-1934-35',
      'adamoli-1934-35', 'bdfutbol-1934-35-match'],
  });
}

redateSet({ season: 1982, matchday: 25, ...REDATE_1982,
  sources: ['tm-1982-83', 'inter-it-cesena', 'inter-it-genoa', 'bdfutbol-1982-83',
    'inter-calcio-1982-83', 'fondazionegenoa-1982-83', 'rsssf-1982-83'],
  explanation: EXPLAIN[1982] });
redateSet({ season: 1991, matchday: 2, ...REDATE_1991,
  sources: ['tm-1991-92', 'betexplorer-1991-92', 'fbref-1991-92', 'rsssf-1991-92'],
  explanation: EXPLAIN[1991] });
redateSet({ season: 2001, matchday: 1, ...REDATE_2001,
  sources: ['rsssf-2001-02', 'tm-2001-02'], explanation: EXPLAIN[2001] });

const ROUND_EXPLAIN_1947 = 'engsoccerdata drifts +7 days from mid-February 1948 and scrambles the May/June round labels. RSSSF round headers and the Transfermarkt schedule agree on the actual date of this round.';

function redateAll(season, matchday, esDate, actual, exclude = []) {
  const list = rows.filter((r) => r.season === season && r.date === esDate);
  if (list.length !== 10) {
    throw new Error(`expected 10 fixtures on ${season} ${esDate}, found ${list.length}`);
  }
  for (const row of list) {
    if (exclude.includes(`${row.home}|${row.away}`)) continue;
    corrections.push({
      type: 'redate', season, matchday,
      original: { season, date: esDate, home: row.home, away: row.away, hg: row.hg, vg: row.vg },
      corrected: { season, date: actual, home: row.home, away: row.away, hg: row.hg, vg: row.vg },
      explanation: ROUND_EXPLAIN_1947,
      sources: ['rsssf-1947-48', 'tm-1947-48'],
    });
  }
}
for (const [md, esDate, actual] of REDATE_ROUNDS_1947) {
  // The two 23a fixtures postponed to March are corrected fixture-by-fixture
  // below (raw label 1948-02-29 -> 1948-03-04 / 1948-03-11), so they are
  // excluded from the round-level re-date to avoid double-targeting.
  const excl = md === 23
    ? ['Bologna FC|Lucchese', 'Vicenza Calcio|US Alessandria 1912']
    : [];
  redateAll(1947, md, esDate, actual, excl);
}

// Fixture-level 1947-48 re-dates approved 2026-12-06 (M3 supplementary
// investigation). Explanations and sources per fixture group.
const FIX_EXPLAIN_1947 = {
  12: 'Postponed by one week: played on 14 December 1947, a national-team break day (RSSSF 12a footnote "* played 14 dic 1947"; BDFutbol full calendar).',
  15: 'Played in advance on Saturday 9 November 1947 (a national-team break day), although matchday 15 was scheduled for the 1 January 1948 midweek round. it.wikipedia (Salernitana and Genoa season pages: "15a giornata - anticipo"), salernitananews.it (same date and exact scorers), BDFutbol and the Transfermarkt MD15 date cell (1947-11-09) agree. The M0 characterization of the Transfermarkt date as a typo is withdrawn.',
  16: 'Played on Epiphany Monday, 6 January 1948 (RSSSF 16a footnote "* played 6 gen 1948"; BDFutbol).',
  20: 'Long postponement: played on 4 April 1948, a national-team break day (RSSSF 20a footnote "* played 4 apr 1948"; BDFutbol).',
  23: 'Postponed to midweek dates (RSSSF 23a round, nominal 22/02/1948: "Bologna - Lucchese 2-2 *" and "Vicenza - Alessandria 0-3 **" with footnotes "* played 4 mar 1948" and "** played 11 mar 1948"; BDFutbol agrees).',
  30: 'Matchday 30 was spread over 15-22 April 1948 because of the general election of 18 April (RSSSF 30a round dated "15-22 apr 1948" with footnote "* due to general election matches were spread over one week" and per-fixture markers *1..*6: *1=15 apr, *2=between 15 and 17 apr (precise data unclear), *3=17 apr, *4=21 apr, *5=21 or 22 apr, *6=22 apr; BDFutbol per-fixture calendar; it.wikipedia scheduling notes). Juventus-Napoli and Roma-Lazio keep the raw 21/04 label (markers *4 and *5 with BDFutbol both 21/04), so they need no correction.',
};
const FIX_SOURCES_1947 = {
  '12|Atalanta|Lucchese': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '15|Salernitana Calcio 1919|Genoa CFC': ['wiki-salernitana-1947-48', 'wiki-genoa-1947-48',
    'salernitananews-1947-48', 'bdfutbol-1947-48', 'tm-1947-48', 'wikipedia-seriea-1947-48'],
  '16|Pro Patria|US Alessandria 1912': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '16|Lucchese|Sampdoria': ['bdfutbol-1947-48', 'calcio-seriea-1947-48', 'rsssf-1947-48'],
  '20|US Alessandria 1912|Sampdoria': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '23|Bologna FC|Lucchese': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '23|Vicenza Calcio|US Alessandria 1912': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '30|Inter|US Livorno': ['rsssf-1947-48', 'bdfutbol-1947-48', 'lanuovastampa-1948-04-16'],
  '30|Atalanta|AC Milan': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '30|Bologna FC|Vicenza Calcio': ['bdfutbol-1947-48', 'wiki-vicenza-1947-48', 'wiki-bologna-1947-48', 'rsssf-1947-48'],
  '30|ACF Fiorentina|AS Bari': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '30|Lucchese|US Alessandria 1912': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '30|Salernitana Calcio 1919|Torino FC': ['rsssf-1947-48', 'bdfutbol-1947-48', 'wiki-salernitana-1947-48'],
  '30|Unione Triestina|Pro Patria': ['rsssf-1947-48', 'bdfutbol-1947-48'],
  '30|Sampdoria|Genoa CFC': ['rsssf-1947-48', 'bdfutbol-1947-48'],
};
const FIX_UNCERTAINTY_1947 = {
  '30|Inter|US Livorno': 'Inter official match centre (https://www.inter.it/it/match_center/794) and the inter-calcio.it archive ("17-04-1948 Inter-Livorno 1-0") state 17 April. 15 April is supported by the RSSSF per-fixture footnote (*1), BDFutbol and the citation to La Nuova Stampa of 16/04/1948 reporting the result (the newspaper scan itself has NOT been directly inspected). Approved decision: retain 15 April and record the club-archive disagreement.',
  '30|Bologna FC|Vicenza Calcio': "Bologna's official club archive (https://www.bolognafc.it/storico-stagione/1947-48/) states 'Bologna, 15 aprile 1948 BOLOGNA-VICENZA 2-1', while BDFutbol and the it.wikipedia Vicenza and Bologna season pages state 17 April ('30a giornata - anticipo', the Saturday before election day). RSSSF marker *2 = 'played between 15 and 17 apr 1948 (precise data unclear)'. The same archive entry also mislabels the matchday (29th instead of 30th). Approved decision: adopt 17 April provisionally; disagreement documented.",
  '30|ACF Fiorentina|AS Bari': "RSSSF marker *2 = 'played between 15 and 17 apr 1948 (precise data unclear)'; the approved 17 April rests on BDFutbol (election-Saturday round).",
  '30|Lucchese|US Alessandria 1912': "RSSSF marker *2 = 'played between 15 and 17 apr 1948 (precise data unclear)'; the approved 17 April rests on BDFutbol (election-Saturday round).",
  '30|Unione Triestina|Pro Patria': "RSSSF marker *2 = 'played between 15 and 17 apr 1948 (precise data unclear)'; the approved 17 April rests on BDFutbol (election-Saturday round).",
  '30|Salernitana Calcio 1919|Torino FC': 'RSSSF marker *3 = 17 apr; BDFutbol agrees; the it.wikipedia Salernitana page notes the round was moved to the Saturday before the election.',
  '16|Lucchese|Sampdoria': 'RSSSF lists this fixture in the 16a round without a per-fixture date annotation; the 6 January date rests on BDFutbol and calcio-seriea.net (matchday 16, 06/01/48, 2-1, Ugo Conti penalty at 31 minutes, matching RSSSF match record), whose upstream independence from other databases is not established.',
  '15|Salernitana Calcio 1919|Genoa CFC': 'RSSSF lists this fixture in the 15a round (1 January) without an advance-date annotation; the 9 November 1947 date rests on the two it.wikipedia season pages, salernitananews.it, BDFutbol and the Transfermarkt matchday date cell.',
};
for (const [md, rawDate, actual, home, away] of REDATE_FIXTURES_1947) {
  const row = findRow(1947, rawDate, home, away);
  const key = `${md}|${home}|${away}`;
  corrections.push({
    type: 'redate', season: 1947, matchday: md,
    original: { season: 1947, date: rawDate, home, away, hg: row.hg, vg: row.vg },
    corrected: { season: 1947, date: actual, home, away, hg: row.hg, vg: row.vg },
    explanation: FIX_EXPLAIN_1947[md], sources: FIX_SOURCES_1947[key],
    ...(FIX_UNCERTAINTY_1947[key] ? { uncertainty: FIX_UNCERTAINTY_1947[key] } : {}),
  });
}

// 1947-48 matchday 2: single Saturday fixture (see REDATE_MD2_1947).
redateSet({ season: 1947, matchday: 2, ...REDATE_MD2_1947,
  sources: ['tm-1947-48', 'solosalerno-1947-48', 'salernitananews-1947-48',
    'wiki-salernitana-1947-48'],
  explanation: 'Played on Saturday 20/09/1947 to avoid coinciding with the patron-saint celebrations of Salerno (solosalerno.it, citing Carella, "Salernitana 1919/1989", Boccia Editore 1989; corroborated by salernitananews.it and the it.wikipedia season page). The Transfermarkt schedule gives the same per-fixture date. The other nine fixtures of the round remain on 1947-09-21.' });

for (const s of SWAPS) {
  const row = findRow(s.season, s.date, s.original[0], s.original[1]);
  if (row.hg !== s.original[2] || row.vg !== s.original[3]) {
    throw new Error(`swap score mismatch on ${s.season} ${s.date} ${s.original[0]} v ${s.original[1]}`);
  }
  corrections.push({
    type: 'swap-home-away', season: s.season, matchday: s.matchday,
    original: { season: s.season, date: s.date, home: s.original[0], away: s.original[1],
      hg: s.original[2], vg: s.original[3] },
    corrected: { season: s.season, date: s.date, home: s.corrected[0], away: s.corrected[1],
      hg: s.corrected[2], vg: s.corrected[3] },
    explanation: s.explanation, sources: s.sources,
    ...(s.uncertainty ? { uncertainty: s.uncertainty } : {}),
  });
}

for (const [home, away, hg, vg] of RESEASON_1946) {
  const row = findRow(1947, '1947-08-06', home, away);
  if (row.hg !== hg || row.vg !== vg) throw new Error(`reseason score mismatch: ${home} v ${away}`);
  corrections.push({
    type: 'reseason', season: 1947, matchday: null,
    original: { season: 1947, date: '1947-08-06', home, away, hg, vg },
    corrected: { season: 1946, date: '1947-07-06', home, away, hg, vg },
    explanation: 'Make-up round played on 06/07/1947 that completed the exceptional three-phase 1946-47 championship; engsoccerdata misfiled it into season 1947 (1947-48), where its two non-participating clubs create phantom roster entries. Corrected to season 1946 with its actual date. RSSSF lists the round under 1946-47 with date 06/07/1947; Transfermarkt agrees.',
    sources: ['rsssf-1946-47', 'rsssf-1947-48', 'tm-1946-47'],
  });
}

let md = 39;
for (let i = 0; i < ADDITIONS_1947.length; i++) {
  const [date, home, away, hg, vg] = ADDITIONS_1947[i];
  if (i % 10 === 0) md = 39 + i / 10;
  corrections.push({
    type: 'add-fixture', season: 1947, matchday: md,
    original: null,
    corrected: { season: 1947, date, home, away, hg, vg },
    explanation: `Fixture of matchday ${md} (${date}), absent from engsoccerdata. Recovered from the RSSSF 1947/48 season table and cross-checked against the Transfermarkt schedule (scores agree on all 40 fixtures).`,
    sources: ['rsssf-1947-48', 'tm-1947-48'],
  });
}

// Deterministic ordering and stable ids: sort by (original season, type, date,
// home, away), then number sequentially per type+season.
const TYPE_ORDER = { redate: 0, reseason: 1, 'swap-home-away': 2, 'add-fixture': 3, 'correct-score': 4 };
const PREFIX = { redate: 'REDATE', reseason: 'RESEASON', 'swap-home-away': 'SWAP', 'add-fixture': 'ADD', 'correct-score': 'SCORE' };
corrections.sort((a, b) => {
  const ka = a.original ? a.original.season : a.corrected.season;
  const kb = b.original ? b.original.season : b.corrected.season;
  if (ka !== kb) return ka - kb;
  if (TYPE_ORDER[a.type] !== TYPE_ORDER[b.type]) return TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
  const da = a.original ? a.original.date : a.corrected.date;
  const db = b.original ? b.original.date : b.corrected.date;
  if (da !== db) return da < db ? -1 : 1;
  const ha = a.original ? a.original.home : a.corrected.home;
  const hb = b.original ? b.original.home : b.corrected.home;
  if (ha !== hb) return ha < hb ? -1 : 1;
  return (a.original ? a.original.away : a.corrected.away) <
    (b.original ? b.original.away : b.corrected.away) ? -1 : 1;
});
const counters = {};
for (const c of corrections) {
  const sk = c.original ? c.original.season : c.corrected.season;
  const key = `${PREFIX[c.type]}-${sk}`;
  counters[key] = (counters[key] || 0) + 1;
  c.id = `${key}-${String(counters[key]).padStart(3, '0')}`;
}

// ---------------------------------------------------------------------------
// Validation and output
// ---------------------------------------------------------------------------

const counts = deriveCounts(rows, { corrections, sourceRegistry: SOURCES });
const EXPECTED = { uniqueRecords: 215, fieldModifications: 237, additions: 40 };
for (const k of Object.keys(EXPECTED)) {
  if (counts[k] !== EXPECTED[k]) {
    throw new Error(`derived ${k} = ${counts[k]}, expected ${EXPECTED[k]}`);
  }
}
if (counts.problems.length) throw new Error('unmatched originals: ' + counts.problems.join('; '));

// Structural validation of the corrected archive.
const { seasons } = applyCorrections(rows, { corrections }, (n) =>
  Object.prototype.hasOwnProperty.call(TEAM_DISPLAY, n) ? TEAM_DISPLAY[n] : n);
const bySeason = Object.fromEntries(seasons.map((s) => [s.y, s]));
const EXPECTED_SHAPE = { 1934: [240, 16], 1946: [380, 20], 1947: [420, 21], 1952: [306, 18],
  1965: [306, 18], 1982: [240, 16], 1991: [306, 18], 2001: [306, 18] };
for (const [y, [fx, teams]] of Object.entries(EXPECTED_SHAPE)) {
  const s = bySeason[y];
  if (!s) throw new Error(`corrected season ${y} missing`);
  if (s.matches.length !== fx || s.teams.length !== teams) {
    throw new Error(`season ${y}: got ${s.matches.length} fixtures / ${s.teams.length} teams, expected ${fx}/${teams}`);
  }
  const seen = new Set();
  const byDate = {};
  for (const [date, h, a] of s.matches) {
    const key = `${h}|${a}`;
    if (seen.has(key)) throw new Error(`season ${y}: duplicate directed pairing ${key}`);
    seen.add(key);
    (byDate[date] = byDate[date] || []).push([h, a]);
  }
  for (const [date, list] of Object.entries(byDate)) {
    const c = {};
    for (const [h, a] of list) { c[h] = (c[h] || 0) + 1; c[a] = (c[a] || 0) + 1; }
    const clash = Object.entries(c).filter(([, n]) => n > 1);
    if (clash.length) throw new Error(`season ${y}: club clash on ${date}: ${JSON.stringify(clash)}`);
  }
}

const manifest = {
  schema: 'history-corrections/1',
  description: 'Reviewed corrections manifest for the eight recovered historical seasons. Every correction is validated against the pinned raw input and carries source evidence; counts in reports are derived programmatically from this file (see scripts/history-corrections.cjs), never hand-maintained.',
  rawInput: {
    repository: PINNED_RAW_INPUT.repository,
    file: PINNED_RAW_INPUT.file,
    gitBlob: PINNED_RAW_INPUT.gitBlob,
    sha256: PINNED_RAW_INPUT.sha256,
    acquisition: 'node scripts/fetch-raw-history.cjs (stored untracked under data/raw/)',
  },
  recoveredSeasons: [1934, 1946, 1947, 1952, 1965, 1982, 1991, 2001],
  seasonNotes: {
    1982: 'Round ordering of 20 vs 27 March 1983 was disputed between RSSSF and Transfermarkt. Approved resolution (project owner, 2026-12-06): adopt the Transfermarkt ordering, supported by official club records (Inter: Inter-Cesena 3-1 on 20/03/1983, Genoa-Inter 2-3 on 27/03/1983), BDFutbol (explicitly matchday 25), inter-calcio.it and Fondazione Genoa. The RSSSF disagreement is recorded on every affected fixture.',
    1991: 'Round ordering of 15 vs 22 September 1991 was disputed between RSSSF and Transfermarkt/BetExplorer. Approved resolution (project owner, 2026-12-06): adopt the Transfermarkt/BetExplorer ordering, additionally supported by FBref (Fiorentina 1-2 Foggia and Juventus 1-1 Milan on 15/09/1991; Roma 0-0 Genoa and Sampdoria 4-0 Inter on 22/09/1991).',
    1965: 'Cagliari-Bologna (matchday 18) is dated 23 January 1966 by RSSSF, the Wikipedia results grid and the storiadelcagliari.it match report; a Transfermarkt matchday hint suggests a midweek date without independent confirmation. The 23 January 1966 date is retained and the contradiction recorded.',
    1947: 'The 42-matchday reconciliation (including midweek rounds MD30 and MD33, the Saturday fixture Salernitana-Lazio of matchday 2, and the re-dated MD38 of 06/06/1948) is preserved in docs/historical-data-audit-m0.json. Fixture-level chronology amendments approved by the project owner on 2026-12-06 (M3 supplementary investigation): MD12 Atalanta-Lucchese played 14/12/1947 (postponed, national-team break); MD15 Salernitana-Genoa played in advance on 09/11/1947 (the M0 "Transfermarkt typo" characterization is withdrawn); MD16 Pro Patria-Alessandria and Lucchese-Sampdoria played 06/01/1948 (Epiphany Monday; the latter corroborated by calcio-seriea.net, whose upstream independence is not established); MD20 Alessandria-Sampdoria played 04/04/1948; MD23 Bologna-Lucchese 04/03/1948 and Vicenza-Alessandria 11/03/1948 (postponed); MD30 spread 15-22/04/1948 around the general election of 18 April with a fixture-specific calendar (Inter-Livorno retained 15/04; six fixtures 17/04; Sampdoria-Genoa 22/04; Juventus-Napoli and Roma-Lazio keep the raw 21/04 label). Documented disagreements: Bologna official archive dates Bologna-Vicenza 15/04 (17/04 adopted provisionally) and mislabels the matchday; Inter official match centre and inter-calcio.it date Inter-Livorno 17/04 (15/04 retained per RSSSF footnote, BDFutbol and a citation to La Nuova Stampa of 16/04/1948 — the scan itself not directly inspected).',
  },
  sourceRegistry: SOURCES,
  corrections,
};

function main() {
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(manifest, null, 2) + '\n');

  console.log(`written ${path.relative(ROOT, OUTPUT)} — ${corrections.length} corrections ` +
    `(${counts.uniqueRecords} original records, ${counts.fieldModifications} field modifications, ` +
    `${counts.additions} added fixtures)`);
  for (const [y, ps] of Object.entries(counts.perSeason).sort((a, b) => a[0] - b[0])) {
    console.log(`  season ${y}: ${ps.corrections} corrections, ${ps.fieldModifications} field mods, ` +
      `${ps.additions} additions, types ${JSON.stringify(ps.byType)}`);
  }
}

module.exports = { manifest, counts, main };

if (require.main === module) main();
