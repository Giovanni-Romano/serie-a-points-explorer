// Shared presentation, translation and preference handling. Calculations live separately.
const ITALIAN = {
  "Highlighted season": "Stagione evidenziata",
  "{matches} results through {date} · {min} match per club": "{matches} risultati fino al {date} · {min} partita per squadra",
  "{matches} results through {date} · {min} matches per club": "{matches} risultati fino al {date} · {min} partite per squadra",
  "Fit y-axis to data": "Adatta l’asse y ai dati",
  "Use full y-axis": "Usa l’intero asse y",
  "{season}: {matches} matches completed by every club": "{season}: {matches} partite completate da ogni squadra",
  "{season} · {matches} matches per club": "{season} · {matches} partite per squadra",
  "{season} · at least {matches} matches per club": "{season} · almeno {matches} partite per squadra",

  "{seasons} season · {clubs} club-seasons · {first} to {last}": "{seasons} stagione · {clubs} squadre-stagioni · da {first} a {last}",
  "Early-season signals": "Segnali di inizio stagione",
  "How informative is the early table?": "Quanto ci dice la classifica iniziale?",
  "Follow how early points and standings relate to the final outcome or to performance in the remaining matches.": "Scopri come punti e posizioni iniziali sono associati al risultato finale o al rendimento nelle partite rimanenti.",
  "First season": "Prima stagione",
  "Last season": "Ultima stagione",
  "Show individual-season curves": "Mostra le curve delle singole stagioni",
  "Completed seasons only · 20 clubs · 38 matches per club": "Solo stagioni concluse · 20 squadre · 38 partite per squadra",
  "Comparison outcome": "Risultato da confrontare",
  "Final-season outcome": "Risultato di fine stagione",
  "Remaining matches": "Partite rimanenti",
  "Pearson correlation": "Correlazione di Pearson",
  "Spearman correlation": "Correlazione di Spearman",
  "Points correlation by matches played": "Correlazione dei punti per numero di partite giocate",
  "Standing correlation by matches played": "Correlazione delle posizioni per numero di partite giocate",
  "Adjusted points · Before each match": "Punti corretti · Prima di ogni partita",
  "Individual seasons": "Singole stagioni",
  "Standing position": "Posizione in classifica",
  "Correlation by matches played": "Correlazione per numero di partite giocate",
  "Pooled across all selected club-seasons. Individual-season curves describe variation, not uncertainty bands.": "Calcolata congiuntamente su tutte le squadre-stagioni selezionate. Le curve delle singole stagioni mostrano la variabilità, non bande di incertezza.",
  "Unadjusted points · r": "Punti non corretti · r",
  "Adjusted points · r": "Punti corretti · r",
  "Standing · ρ": "Posizione · ρ",
  "Club-seasons": "Squadre-stagioni",
  "Descriptive associations, not probabilities or a threshold at which a statistic becomes reliable. Confidence bands are not estimated.": "Associazioni descrittive, non probabilità né soglie oltre cui una statistica diventa affidabile. Non stimiamo bande di confidenza.",
  "Matches played per club": "Partite giocate per squadra",
  "{metric} · {matches} matches: {value}": "{metric} · {matches} partite: {value}",
  "How closely do early results relate to the final season? The final total includes the matches already played.": "Quanto sono associati i risultati iniziali al risultato finale? Il totale finale include le partite già giocate.",
  "How closely do early results relate to performance in the remaining matches? For each club, the two sets of matches do not overlap.": "Quanto sono associati i risultati iniziali al rendimento nelle partite rimanenti? Per ciascuna squadra, i due insiemi di partite non si sovrappongono.",
  "Choose a first season no later than the last season.": "La prima stagione non deve essere successiva all’ultima.",
  "{seasons} seasons · {clubs} club-seasons · {first} to {last}": "{seasons} stagioni · {clubs} squadre-stagioni · da {first} a {last}",
  "Early points and final points": "Punti iniziali e punti finali",
  "Early points and remaining-match points per game": "Punti iniziali e media punti nelle partite rimanenti",
  "Early standing and final standing": "Posizione iniziale e posizione finale",
  "Early standing and remaining-match ranking": "Posizione iniziale e graduatoria delle partite rimanenti",
  "Three ways to put a league table in context.": "Tre modi per leggere una classifica nel suo contesto.",
  "When does the table tell us more?": "Quando ci dice di più la classifica?",
  "Explore how early results relate to the final season and to the matches still to come.": "Esplora come i risultati iniziali sono associati al risultato finale e alle partite ancora da giocare.",
  "Explore early-season signals": "Esplora i segnali di inizio stagione",

  "Points from match results, without a schedule correction.": "Punti ottenuti dai risultati delle partite, senza correzione per il calendario.",
  "Assess opponents using all available season results, including later matches. The live season uses results so far.": "Valuta gli avversari con tutti i risultati disponibili della stagione, anche quelli successivi. Per la stagione in corso usa i risultati finora disponibili.",
  "Assess opponents using only information available before each match, including estimates based on previous seasons.": "Valuta gli avversari con le sole informazioni disponibili prima di ogni partita, comprese le stime basate sulle stagioni precedenti.",
  "Choose a season or click a historical point to highlight it.": "Scegli una stagione o fai clic su un punto storico per evidenziarla.",
  "Highlight a season": "Evidenzia una stagione",
  "No highlight": "Nessuna evidenziazione",
  "Highlighted season: {season}": "Stagione evidenziata: {season}",
  "Clear highlight": "Rimuovi evidenziazione",
  "Schedule correction": "Correzione per il calendario",
  "Main navigation": "Navigazione principale",
  "Comparison settings": "Impostazioni del confronto",
  Contents: "Indice",
  "Archive summary": "Riepilogo dell’archivio",
  "Position {position} after {matches} matches":
    "Posizione {position} dopo {matches} partite",
  "Serie A Observatory": "Osservatorio Serie A",
  "Football, in perspective": "Il calcio, in prospettiva",
  "Historical points": "Punti nella storia",
  "League overview": "Panoramica del campionato",
  "Position comparison": "Confronto per posizione",
  Methods: "Metodi",
  "Data & sources": "Dati e fonti",
  "Equal-games tables": "Classifiche a parità di partite",
  "Schedule adjustment": "Correzione per il calendario",
  "Historical priors": "Informazioni dalle stagioni precedenti",
  Validation: "Validazione",
  "Archive coverage": "Copertura dell’archivio",
  "Sources & credits": "Fonti e riconoscimenti",
  "Skip to content": "Vai al contenuto",
  "Open navigation": "Apri il menu",
  "Close navigation": "Chiudi il menu",
  "Switch to dark theme": "Attiva il tema scuro",
  "Switch to light theme": "Attiva il tema chiaro",
  Language: "Lingua",
  "Independent football analysis": "Analisi indipendente del calcio",
  "Explore the archive": "Esplora l’archivio",
  "Read the methods": "Scopri i metodi",
  Explore: "Esplora",
  "Choose your perspective": "Scegli il tuo punto di vista",
  "Two ways to put a league table in context.":
    "Due modi per leggere una classifica nel suo contesto.",
  "All positions, one view.": "Tutte le posizioni, una prospettiva.",
  "One position, a closer look.": "Una posizione, più in dettaglio.",
  "Compare every place in the table with past seasons, with or without a schedule adjustment.":
    "Confronta ogni posizione in classifica con le stagioni passate, con o senza correzione per il calendario.",
  "Explore the distribution, the historical evidence and a points benchmark of your own.":
    "Esplora la distribuzione, i dati storici e una soglia di punti scelta da te.",
  "Open league overview": "Apri la panoramica",
  "Open position comparison": "Apri il confronto",
  "A transparent view of the game.": "Un’analisi trasparente del gioco.",
  "Every result starts with a question. Every comparison comes with its assumptions. Explore how the tables are reconstructed, how schedules are adjusted, and what the numbers can—and cannot—tell us.":
    "Ogni risultato nasce da una domanda. Ogni confronto ha le sue ipotesi. Scopri come ricostruiamo le classifiche, come correggiamo il calendario e cosa possono dirci i numeri.",
  "Included seasons": "Stagioni incluse",
  "From the first national league": "Dall’inizio del girone unico",
  "Latest season in the archive": "Ultima stagione nell’archivio",
  "Three points for every win, across every era.":
    "Tre punti per ogni vittoria, in tutte le epoche.",
  "See every club’s points in the context of earlier seasons, after the same number of matches.":
    "Leggi i punti di ogni squadra nel contesto delle stagioni passate, dopo lo stesso numero di partite.",
  "How unusual are the points at a particular position? Compare a season or test your own benchmark.":
    "Quanto sono insoliti i punti a una certa posizione? Confronta una stagione o prova una soglia scelta da te.",
  "Matches played": "Partite giocate",
  "Per club": "Per squadra",
  "Season in focus": "Stagione in esame",
  Positions: "Posizioni",
  "Example: 1, 4–6, 20": "Esempio: 1, 4–6, 20",
  "League position": "Posizione in classifica",
  "Benchmark points": "Soglia di punti",
  "Optional; leave empty for the selected club":
    "Facoltativa; lascia vuoto per usare i punti della squadra",
  Automatic: "Automatica",
  "Historical period": "Periodo storico",
  "All available seasons": "Tutte le stagioni disponibili",
  "Since 1994–95": "Dal 1994–95",
  "Since 2004–05": "Dal 2004–05",
  "League format": "Formato del campionato",
  "All formats": "Tutti i formati",
  "20 clubs": "20 squadre",
  "21 clubs": "21 squadre",
  "18 clubs": "18 squadre",
  "16 clubs": "16 squadre",
  "With hindsight": "Con il senno di poi",
  "Before each match": "Prima di ogni partita",
  "Check for updates": "Controlla aggiornamenti",
  "About these comparisons": "Come leggere i confronti",
  "Historical seasons": "Stagioni storiche",
  "Unadjusted points": "Punti non corretti",
  "Adjusted points": "Punti corretti",
  Points: "Punti",
  Position: "Posizione",
  Club: "Squadra",
  Season: "Stagione",
  Correction: "Correzione",
  "Correction (pts)": "Correzione (punti)",
  "More points": "Più punti",
  "Same points": "Stessi punti",
  "Fewer points": "Meno punti",
  Clubs: "Squadre",
  "W–D–L": "V–N–P",
  "Season details": "La stagione in dettaglio",
  "Position-by-position comparison": "Confronto posizione per posizione",
  "Historical evidence": "Dati storici del confronto",
  "Download CSV": "Scarica CSV",
  "Points by league position": "Punti per posizione in classifica",
  "Points through time": "I punti nel tempo",
  "Distribution across seasons": "Distribuzione tra le stagioni",
  Mean: "Media",
  Median: "Mediana",
  Mode: "Moda",
  Range: "Intervallo",
  "Sample size": "Numero di stagioni",
  "At or below the benchmark": "Punti uguali o inferiori",
  "At or above the benchmark": "Punti uguali o superiori",
  "Hypothetical benchmark": "Soglia ipotetica",
  "Observed club": "Squadra in esame",
  "No archived club": "Squadra non disponibile",
  "Raw-table position": "Posizione nella classifica non corretta",
  "Model-based estimate": "Stima basata su un modello",
  "Method & assumptions": "Metodo e ipotesi",
  "Data coverage": "Copertura dei dati",
  "Updated results, clearly sourced.":
    "Risultati aggiornati, fonti trasparenti.",
  "Know what is included, where it comes from and how it is refreshed.":
    "Scopri cosa è incluso, da dove provengono i dati e come vengono aggiornati.",
  "Understand the comparison.": "Comprendere il confronto.",
  "The definitions, assumptions and checks behind every chart.":
    "Definizioni, ipotesi e verifiche alla base di ogni grafico.",
  "Match results": "Risultati delle partite",
  "Current snapshot": "Dati della stagione in corso",
  "Latest available result": "Ultimo risultato disponibile",
  "Checking for updates…": "Controllo degli aggiornamenti…",
  "No completed results": "Nessun risultato completo",
  "Archive includes {seasons} seasons and {matches} results.":
    "L’archivio include {seasons} stagioni e {matches} risultati.",
  "{matches} results through {date} · {min}–{max} matches per club":
    "{matches} risultati fino al {date} · {min}–{max} partite per squadra",
  "Latest results checked {time}.": "Ultimo controllo: {time}.",
  "Updates unavailable. Showing the saved snapshot.":
    "Aggiornamenti non disponibili. Sono mostrati i dati salvati.",
  "Snapshot: {coverage}. Checking for updates…":
    "Dati salvati: {coverage}. Controllo degli aggiornamenti…",
  "{season} · after {matches} matches per club":
    "{season} · dopo {matches} partite per squadra",
  "Points after {matches} matches": "Punti dopo {matches} partite",
  "{count} historical seasons · target season excluded":
    "{count} stagioni storiche · esclusa la stagione in esame",
  "{club} · {points} unadjusted points after {matches} matches":
    "{club} · {points} punti non corretti dopo {matches} partite",
  "Testing a hypothetical benchmark of {points} points.":
    "Confronto con una soglia ipotetica di {points} punti.",
  "Historical shares at the same raw-table position; they are descriptive comparisons, not probabilities of future results.":
    "Quote storiche alla stessa posizione nella classifica non corretta: sono confronti descrittivi, non probabilità di risultati futuri.",
  "Each dot is a historical season. Positions follow the unadjusted table in every mode.":
    "Ogni punto rappresenta una stagione storica. Le posizioni seguono sempre la classifica non corretta.",
  "Historical points by season": "Punti storici per stagione",
  "Points at each league position by season":
    "Punti per posizione nelle stagioni storiche",
  "Year the season began": "Anno di inizio della stagione",
  points: "punti",
  "adjusted points": "punti corretti",
  "unadjusted points": "punti non corretti",
  "observed target season": "stagione in esame",
  Benchmark: "Soglia",
  "{club}: {points} unadjusted points": "{club}: {points} punti non corretti",
  "{club} ({season}; {points} {unit})": "{club} ({season}; {points} {unit})",
  "The benchmark and the observed club are shown separately.":
    "La soglia e i punti della squadra sono mostrati separatamente.",
  "Enter a whole number of matches between 1 and 42 and valid positions between 1 and 20.":
    "Inserisci un numero intero di partite tra 1 e 42 e posizioni valide tra 1 e 20.",
  "No comparison is available for these filters. Try fewer matches or a broader historical period.":
    "Nessun confronto disponibile con questi filtri. Prova con meno partite o un periodo storico più ampio.",
  "Check the position, matches played and benchmark points. The benchmark must be between 0 and three times the matches played.":
    "Controlla posizione, partite e soglia di punti. La soglia deve essere compresa tra zero e tre volte le partite giocate.",
  "Schedule adjustment needs the archived club’s first M fixtures. Choose Unadjusted points to test points without an archived schedule.":
    "La correzione richiede le prime M partite della squadra in archivio. Scegli Punti non corretti per provare una soglia senza un calendario disponibile.",
  "The schedule estimate could not be calculated. Choose Unadjusted points or try another season.":
    "Non è stato possibile calcolare la correzione. Scegli Punti non corretti o un’altra stagione.",
  "The standard Serie A championship was not played in 1943-44 and 1944-45 (only unofficial wartime regional competitions took place), so those seasons are absent from the archive. The 1945-46 championship was officially played as an exceptional multi-stage competition and remains excluded because its grouped format is incompatible with the single-table methodology; excluded seasons are listed below.":
    "Il campionato di Serie A standard non fu disputato nel 1943-44 e nel 1944-45 (ebbero luogo solo competizioni belliche regionali non ufficiali), quindi quelle stagioni non sono presenti in archivio. Il campionato 1945-46 fu invece ufficialmente disputato come competizione eccezionale a più fasi e resta escluso perché la sua formula a gironi è incompatibile con la metodologia a tabella unica; le stagioni escluse sono elencate sotto.",
  "Historical archive recovery": "Recupero dell'archivio storico",
  "The archive covers 94 completed championships plus the current season. Eight previously excluded championships (1934-35, 1946-47, 1947-48, 1952-53, 1965-66, 1982-83, 1991-92 and 2001-02) were recovered through documented historical corrections, adding 2,504 fixtures to the usable archive.":
    "L'archivio copre 94 campionati completati più la stagione in corso. Otto campionati precedentemente esclusi (1934-35, 1946-47, 1947-48, 1952-53, 1965-66, 1982-83, 1991-92 e 2001-02) sono stati recuperati tramite correzioni storiche documentate, aggiungendo 2.504 partite all'archivio utilizzabile.",
  "Most recovered fixtures are existing records whose playing date, round attribution or home/away orientation was corrected against historical archives; 40 fixtures are genuinely additional records missing from the original source. One approved score correction (1934-35 Alessandria-Roma 1-6) was applied. Recovered seasons carry the source designation 'engsoccerdata-corrected'; all other historical seasons are unchanged engsoccerdata records.":
    "La maggior parte delle partite recuperate sono record già esistenti di cui è stata corretta la data di disputa, l'attribuzione di giornata o l'orientamento casa/trasferta sugli archivi storici; 40 partite sono record autenticamente aggiuntivi assenti dalla fonte originale. È stata applicata una correzione di risultato approvata (1934-35 Alessandria-Roma 1-6). Le stagioni recuperate portano la designazione di fonte 'engsoccerdata-corrected'; tutte le altre stagioni storiche sono record engsoccerdata invariati.",
  "Every correction is defined reproducibly in the corrections manifest and was verified against independent historical archives, principally the RSSSF round records (compiled from contemporary newspapers), plus Transfermarkt, BDFutbol, official club archives and specialist almanacs. Some historical playing dates remain uncertain where sources disagree; these cases are recorded on the affected fixtures. Displayed points are standardized to three points per win for cross-era comparability, while 2001-02 was played under three-point scoring; earlier championships used two points per win.":
    "Ogni correzione è definita in modo riproducibile nel manifesto delle correzioni ed è stata verificata su archivi storici indipendenti, in particolare le giornate RSSSF (compilate dai quotidiani dell'epoca), oltre a Transfermarkt, BDFutbol, archivi ufficiali dei club e almanacchi specializzati. Alcune date di disputa storiche restano incerte dove le fonti discordano; questi casi sono registrati sulle partite interessate. I punti mostrati sono standardizzati a tre punti per vittoria per la comparabilità tra ere, mentre il 2001-02 si disputava già con tre punti a vittoria; i campionati precedenti usavano due punti a vittoria.",
  "Reconstruction pipeline: the pinned engsoccerdata raw input is checksum-verified, the corrections manifest is generated and validated, the corrected archive is rebuilt deterministically and validated independently against RSSSF round records, and the result is integrated into these pages by a reproducible command. See the corrections manifest and audit reports in the repository:":
    "Pipeline di ricostruzione: l'input grezzo engsoccerdata bloccato è verificato tramite checksum, il manifesto delle correzioni è generato e validato, l'archivio corretto è ricostruito in modo deterministico e validato indipendentemente sulle giornate RSSSF, e il risultato è integrato in queste pagine con un comando riproducibile. Vedi il manifesto delle correzioni e i rapporti di verifica nel repository:",
  "corrections manifest": "manifesto delle correzioni",
  "evidence and validation reports": "prove e rapporti di validazione",
  "Historical archive": "Archivio storico",
  "The historical reference archive covers 94 completed championships, from 1929-30 onward, plus the current season. Eight championships that the original data source recorded incompletely or inconsistently (1934-35, 1946-47, 1947-48, 1952-53, 1965-66, 1982-83, 1991-92 and 2001-02) were recovered through documented, independently verified historical corrections; the standard Serie A championship was not played in 1943-44 and 1944-45 (wartime competitions were regional and unofficial), so those seasons are absent by definition. The official 1945-46 championship, played with grouped multi-stage rounds, remains excluded because its format is incompatible with the single-table round-robin methodology.":
    "L'archivio storico di riferimento copre 94 campionati completati, dal 1929-30 in poi, più la stagione in corso. Otto campionati registrati in modo incompleto o incoerente dalla fonte originale (1934-35, 1946-47, 1947-48, 1952-53, 1965-66, 1982-83, 1991-92 e 2001-02) sono stati recuperati tramite correzioni storiche documentate e verificate indipendentemente; il campionato di Serie A standard non fu disputato nel 1943-44 e nel 1944-45 (le competizioni belliche furono regionali e non ufficiali), quindi quelle stagioni non sono presenti per definizione. Il campionato ufficiale 1945-46, disputato con gironi a più fasi, resta escluso perché la sua formula è incompatibile con la metodologia del girone a tabella unica.",
  "The Observatory reconstructs standings from raw match results. They may differ from official historical standings because administrative adjustments (points deductions, match awards, forced relegations) are not modeled, and because historical tie-breaking rules of the era are replaced by the site's uniform tie-breaking. Reconstructed points are therefore a statistical reference, not an official classification.":
    "L'Osservatorio ricostruisce le classifiche dai risultati delle partite. Possono differire dalle classifiche storiche ufficiali perché gli aggiustamenti amministrativi (penalizzazioni di punti, vittorie assegnate, retrocessioni d'ufficio) non sono modellati, e perché le regole di spareggio dell'epoca sono sostituite dal criterio di parità uniforme del sito. I punti ricostruiti sono quindi un riferimento statistico, non una classifica ufficiale.",
  "Every historical correction is defined in a reproducible corrections manifest, validated independently against RSSSF round records and other historical archives, and integrated into these pages by a deterministic command; see the Data page for provenance details and repository links.":
    "Ogni correzione storica è definita in un manifesto delle correzioni riproducibile, validato indipendentemente sulle giornate RSSSF e su altri archivi storici, e integrato in queste pagine con un comando deterministico; vedi la pagina Dati per i dettagli sulla provenienza e i collegamenti al repository.",
  "official multi-stage championship (grouped rounds), incompatible with the single-table methodology":
    "campionato ufficiale a più fasi (gironi), incompatibile con la metodologia a tabella unica",
  "Excluded seasons": "Stagioni escluse",
  "a club appears more than once on a date":
    "una squadra compare più volte nella stessa data",
  "duplicate directed home/away pairings":
    "partite con la stessa squadra di casa e in trasferta duplicate",
  "370 fixtures; expected 380 for 20 teams":
    "370 partite; ne erano previste 380 per 20 squadre",
  "390 fixtures; expected 506 for 23 teams":
    "390 partite; ne erano previste 506 per 23 squadre",
  "348 fixtures; expected 600 for 25 teams":
    "348 partite; ne erano previste 600 per 25 squadre",
  "Independent project. Reconstructed points, not official sanction-adjusted standings.":
    "Progetto indipendente. Punti ricostruiti, non classifiche ufficiali con penalizzazioni.",
  "Built for exploration. Read the assumptions before drawing conclusions.":
    "Pensato per esplorare. Leggi le ipotesi prima di trarre conclusioni.",
  "JavaScript is required for the interactive analyses and preference controls.":
    "JavaScript è necessario per le analisi interattive e i controlli delle preferenze.",

  // Historical boundaries / Soglie storiche
  "Historical boundaries": "Soglie storiche",
  "Compare a team's points trajectory with historical boundaries for achieving a season objective.":
    "Confronta la traiettoria dei punti di una squadra con le soglie storiche per il raggiungimento di un obiettivo stagionale.",
  "Analysis settings": "Impostazioni dell'analisi",
  "Team in focus": "Squadra in esame",
  "Select a team": "Seleziona una squadra",
  "Season objective": "Obiettivo di stagione",
  "Select an objective": "Seleziona un obiettivo",
  "Custom final position": "Posizione finale personalizzata",
  "Select a position": "Seleziona una posizione",
  "Previous 5 seasons": "Ultime 5 stagioni",
  "Previous 10 seasons": "Ultime 10 stagioni",
  "Previous 15 seasons": "Ultime 15 stagioni",
  "Previous 20 seasons": "Ultime 20 stagioni",
  "Show lower boundary": "Mostra la soglia inferiore",
  "Show upper boundary": "Mostra la soglia superiore",
  "Cumulative points and historical boundaries": "Punti cumulati e soglie storiche",
  "Cumulative points of the focus team and historical boundaries by matches played":
    "Punti cumulati della squadra in esame e soglie storiche per partite giocate",
  "Cumulative points": "Punti cumulati",
  "Historical lower boundary": "Soglia storica inferiore",
  "Historical upper boundary": "Soglia storica superiore",
  "Latest match summary": "Riepilogo dell'ultima partita",
  "Measure": "Misura",
  "Value": "Valore",
  "Points minus lower boundary": "Punti meno soglia inferiore",
  "Upper boundary minus points": "Soglia superiore meno punti",
  "Eligible historical seasons": "Stagioni storiche idonee",
  "Eligible team-season observations": "Osservazioni squadra-stagione idonee",
  "Historical boundaries are empirical extrema of the selected reference sample. Crossing one makes a future outcome neither certain nor impossible. Reconstructed ranks may differ from official standings.":
    "Le soglie storiche sono estremi empirici del campione di riferimento selezionato. Superarle non rende un risultato futuro né certo né impossibile. Le posizioni ricostruite possono differire da quelle ufficiali.",
  "Championship": "Scudetto",
  "Champions League (Top 4)": "Champions League (Top 4)",
  "Europa League (Top 5)": "Europa League (Top 5)",
  "Conference League (Top 6)": "Conference League (Top 6)",
  "Avoid relegation": "Evitare la retrocessione",
  "Custom top-k": "Top-k personalizzato",
  "Custom top-{k}": "Top-{k} personalizzato",
  "choose these to compare cumulative points with the historical boundaries.":
    "scegli questi elementi per confrontare i punti cumulati con le soglie storiche.",
  "No eligible completed historical season precedes {season}, so no historical boundary can be drawn. The team's cumulative points are shown without boundaries.":
    "Nessuna stagione storica conclusa e idonea precede il {season}, quindi non si possono tracciare soglie storiche. I punti cumulati della squadra sono mostrati senza soglie.",
  "The analysis could not be calculated for these settings. Try another selection.":
    "Non è stato possibile calcolare l'analisi con queste impostazioni. Prova un'altra selezione.",
  "The selected team does not play in the selected season.":
    "La squadra selezionata non partecipa alla stagione selezionata.",
  "{season} · {team} · {objective} · Reference: {seasons} eligible seasons ({period}), {observations} team-season observations":
    "{season} · {team} · {objective} · Riferimento: {seasons} stagioni idonee ({period}), {observations} osservazioni squadra-stagione",
  "{seasons} seasons, {observations} team-season observations":
    "{seasons} stagioni, {observations} osservazioni squadra-stagione",
  "No eligible completed historical season precedes {season}, so no historical boundary exists for {team}.":
    "Nessuna stagione storica conclusa e idonea precede il {season}, quindi non esiste una soglia storica per {team}.",
  "No historical observation with at least {matches} matches is available in the reference sample ({sample}).":
    "Nel campione di riferimento ({sample}) non è disponibile alcuna osservazione storica con almeno {matches} partite.",
  "In the reference sample ({sample}), no team has ever achieved {objective} with {points} or fewer points after {matches} matches. {team} is at or below the historical lower boundary.":
    "Nel campione di riferimento ({sample}) nessuna squadra ha mai raggiunto {objective} con {points} o meno punti dopo {matches} partite. {team} è sulla soglia storica inferiore o sotto.",
  "In the reference sample ({sample}), every team with at least {points} points after {matches} matches achieved {objective}. {team} is at or above the historical upper boundary.":
    "Nel campione di riferimento ({sample}) ogni squadra con almeno {points} punti dopo {matches} partite ha raggiunto {objective}. {team} è sulla soglia storica superiore o sopra.",
  "{team}'s {points} points after {matches} matches lie in a gap between historical successes and failures: in the reference sample ({sample}) no team achieved {objective} with at most {points} points, and no team with at least {points} points failed to achieve it.":
    "I {points} punti di {team} dopo {matches} partite cadono in un intervallo tra successi e insuccessi storici: nel campione di riferimento ({sample}) nessuna squadra ha raggiunto {objective} con al massimo {points} punti e nessuna squadra con almeno {points} punti non lo ha raggiunto.",
  "{points} points after {matches} matches has both historical precedents: in the reference sample ({sample}) some team achieved {objective} with at most {points} points, and some team with at least {points} points did not.":
    "{points} punti dopo {matches} partite hanno entrambi i precedenti storici: nel campione di riferimento ({sample}) qualche squadra ha raggiunto {objective} con al massimo {points} punti e qualche squadra con almeno {points} punti non lo ha raggiunto.",
  "In the reference sample ({sample}) no team with at least {matches} matches failed to achieve {objective}, so only the lower boundary is defined and {team} is above it.":
    "Nel campione di riferimento ({sample}) nessuna squadra con almeno {matches} partite non ha raggiunto {objective}, quindi è definita solo la soglia inferiore e {team} sta sopra.",
  "In the reference sample ({sample}) no team with at least {matches} matches achieved {objective}, so only the upper boundary is defined and {team} is below it.":
    "Nel campione di riferimento ({sample}) nessuna squadra con almeno {matches} partite ha raggiunto {objective}, quindi è definita solo la soglia superiore e {team} sta sotto.",
  "{matches} matches · {side} boundary {value} points · extreme total {raw} ({determinants}) · {eligible} historical observations":
    "{matches} partite · soglia {side} {value} punti · totale estremo {raw} ({determinants}) · {eligible} osservazioni storiche",
  "Lower": "Inferiore",
  "Upper": "Superiore",
  "{count} more": "altri {count}",
  "{team} · {matches} matches: {points} points — {region}":
    "{team} · {matches} partite: {points} punti — {region}",
  "at or below the lower boundary: never historically achieved":
    "sulla soglia inferiore o sotto: mai raggiunto storicamente",
  "at or above the upper boundary: never historically failed":
    "sulla soglia superiore o sopra: mai mancato storicamente",
  "in the historical gap between successes and failures":
    "nell'intervallo storico tra successi e insuccessi",
  "between the historical boundaries": "tra le soglie storiche",
  "only a lower boundary exists (no historical failure)":
    "esiste solo la soglia inferiore (nessun insuccesso storico)",
  "only an upper boundary exists (no historical success)":
    "esiste solo la soglia superiore (nessun successo storico)",
  "no historical boundary at this stage": "nessuna soglia storica a questo stadio",
  "no eligible historical reference sample": "nessun campione storico di riferimento idoneo",
};
let siteLanguage = document.documentElement.lang === "it" ? "it" : "en";
function t(text, values = {}) {
  const translated = siteLanguage === "it" ? (ITALIAN[text] ?? text) : text;
  return translated.replace(/\{(\w+)\}/g, (_, key) =>
    String(values[key] ?? `{${key}}`),
  );
}
function number(value, decimals = 0) {
  return new Intl.NumberFormat(siteLanguage === "it" ? "it-IT" : "en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
function displayDate(value) {
  return new Intl.DateTimeFormat(siteLanguage === "it" ? "it-IT" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}
function setTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
  if (persist) {
    try {
      localStorage.setItem(
        "serie-a-observatory.theme",
        document.documentElement.dataset.theme,
      );
    } catch {}
  }
  const button = document.getElementById("theme-toggle");
  if (button)
    button.setAttribute(
      "aria-label",
      t(
        document.documentElement.dataset.theme === "dark"
          ? "Switch to light theme"
          : "Switch to dark theme",
      ),
    );
}
function setLanguage(language, render = true) {
  siteLanguage = language === "it" ? "it" : "en";
  document.documentElement.lang = siteLanguage;
  try {
    localStorage.setItem("serie-a-observatory.language", siteLanguage);
  } catch {}
  for (const element of document.querySelectorAll("[data-i18n]"))
    element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll("[data-i18n-placeholder]"))
    element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
  for (const element of document.querySelectorAll("[data-i18n-label]"))
    element.setAttribute("aria-label", t(element.dataset.i18nLabel));
  for (const element of document.querySelectorAll("[data-language-block]"))
    element.hidden = element.dataset.languageBlock !== siteLanguage;
  for (const button of document.querySelectorAll("[data-language]"))
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === siteLanguage),
    );
  const mobileMenu = document.getElementById("mobile-menu");
  if (mobileMenu)
    mobileMenu.setAttribute(
      "aria-label",
      t(
        mobileMenu.getAttribute("aria-expanded") === "true"
          ? "Close navigation"
          : "Open navigation",
      ),
    );
  document.title =
    t(document.body.dataset.pageTitle) + " — " + t("Serie A Observatory");
  setTheme(document.documentElement.dataset.theme, false);
  if (render && typeof draw === "function") draw();
  if (render && typeof renderDataPage === "function") renderDataPage();
  if (render && typeof updateCoverage === "function") updateCoverage();
  if (render && typeof updateFeedStatus === "function") updateFeedStatus();
}
function initializeSite() {
  setLanguage(siteLanguage, false);
  if (window.location?.hash)
    requestAnimationFrame(() =>
      document
        .getElementById(decodeURIComponent(window.location.hash.slice(1)))
        ?.scrollIntoView(),
    );
  for (const button of document.querySelectorAll("[data-language]"))
    button.addEventListener("click", () =>
      setLanguage(button.dataset.language),
    );
  document
    .getElementById("theme-toggle")
    ?.addEventListener("click", () =>
      setTheme(
        document.documentElement.dataset.theme === "dark" ? "light" : "dark",
      ),
    );
  const menu = document.getElementById("mobile-menu");
  const nav = document.getElementById("main-nav");
  menu?.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute(
      "aria-label",
      t(open ? "Close navigation" : "Open navigation"),
    );
    nav.classList.toggle("is-open", open);
  });
  for (const group of document.querySelectorAll(".nav-group"))
    group.addEventListener("toggle", () => {
      if (group.open)
        for (const other of document.querySelectorAll(".nav-group"))
          if (other !== group) other.open = false;
    });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-group"))
      for (const group of document.querySelectorAll(".nav-group"))
        group.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      for (const group of document.querySelectorAll(".nav-group"))
        group.open = false;
      nav?.classList.remove("is-open");
      menu?.setAttribute("aria-expanded", "false");
      menu?.setAttribute("aria-label", t("Open navigation"));
    }
  });
}
document.addEventListener("DOMContentLoaded", initializeSite);
