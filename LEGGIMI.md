# Blackglass

Terminale di mercato per iPhone, iPad, telefoni e tablet Android, Windows e Mac: una web app che si installa dal browser.
Nome, icona, grafica e comandi sono originali. Non è collegata a Bloomberg L.P.
Fino alla versione 20 si chiamava Sestante: indirizzo, copie di sicurezza e dati salvati mantengono il vecchio nome interno, così continuano a funzionare.

## Installazione su iPhone

1. Pubblica questa cartella su un indirizzo **https** (GitHub Pages, Netlify, Cloudflare Pages: bastano i file, non c'è nulla da compilare).
2. Apri l'indirizzo in **Safari**, tocca Condividi, poi **Aggiungi alla schermata Home**.
3. Apri Blackglass dall'icona, vai in **Funzioni, Impostazioni** e incolla le chiavi gratuite:
   - Finnhub (https://finnhub.io/register): azioni USA in tempo reale, notizie, fondamentali, calendari.
   - Twelve Data (https://twelvedata.com/register): storico per i grafici di azioni e cambi.
   - FlyItalyADSB (https://flyitalyadsb.com/it/dati/api/): aerei e rotte sul mappamondo.
   - Claude (https://platform.claude.com/settings/keys), facoltativa e a consumo: conversazione libera con l'assistente.

Le chiavi restano sul dispositivo. Inseriscile dall'app installata: Safari e l'app sulla Home hanno memorie separate.
Crypto e cambi funzionano senza chiavi.

Senza nessuna delle due chiavi (Finnhub e Twelve Data) l'app mostra i **dati di esempio**: AAPL, MSFT, SPY, TLT e GLD, con prezzi di un anno e bilanci fermi alla data indicata in alto. La pagina **Attiva tutta l'app** (`#chiavi`) spiega dove prendere le chiavi e dove incollarle. I dati sono in `demo.json` (fonte Yahoo Finance; i multipli sono calcolati da bilanci e prezzi), la logica in `js/demo.js`. Non si mescolano mai con i dati veri, non fanno scattare avvisi e non vengono salvati nel profilo.

La prima volta l'app si apre in italiano se il browser è in italiano, altrimenti in inglese. Una lingua scelta a mano resta quella.

## Installazione su iPad e tablet Android

- **iPad**: apri l'indirizzo in **Safari**, tocca Condividi in alto a destra, poi **Aggiungi alla schermata Home**.
- **Tablet Android**: come sui telefoni, qui sotto.

In orizzontale, da 1000 pixel, compaiono il menu completo e la lista a destra come sul computer, con voci più alte per le dita. In verticale resta la barra in basso, con i riquadri su due colonne.

## Installazione su Android

1. Apri l'indirizzo in **Chrome** e premi **Installa** nella barra in basso. Se non compare: menu con i tre puntini, poi **Installa app** o **Aggiungi a schermata Home**.
2. Apri Blackglass dalla nuova icona. Tenendola premuta si aprono subito Mercati, Portafoglio, Dashboard e Notizie.

Le app installate dal browser non possono mettere widget nella Home di Android.

## Installazione su Windows

1. Apri l'indirizzo in **Microsoft Edge** o **Chrome** e premi **Installa l'app** nel menu a sinistra, oppure l'icona di installazione nella barra dell'indirizzo.
2. Blackglass compare nel menu Start e si disinstalla come gli altri programmi.

La pagina **Installa l'app** (`#installa`, in Funzioni) riconosce il dispositivo, mostra i passi per tutti i dispositivi e il codice QR del link. `icons/qr.svg` punta all'indirizzo pubblicato qui: se pubblichi altrove, rifallo e cambia `QR` in `js/installa.js`.

## Installazione su Mac

1. Apri lo stesso indirizzo in **Safari** (macOS Sonoma 14 o più recente), poi **File, Aggiungi al Dock**. In Chrome o Edge usa l'icona di installazione nella barra dell'indirizzo.
2. Apri Blackglass dal Dock. I dati sono separati da quelli dell'iPhone: in **Profilo** collega i dispositivi oppure ripristina una copia di sicurezza.

Da 1000 pixel di larghezza `js/desktop.js` aggiunge il menu completo, la lista con le notizie a destra e le scorciatoie da tastiera (tasto `?` per l'elenco). Una finestra più stretta usa la versione per telefono.
La chiave gratuita Finnhub regge un collegamento dal vivo per volta: con due dispositivi aperti insieme, uno dei due passa agli aggiornamenti periodici.

## Widget

In Funzioni, alla voce Widget, si creano riquadri con il portafoglio, una dashboard, un titolo o una lista.

- **iPhone**: li disegna [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), un'app gratuita, perché una web app non può aggiungere widget. La pagina Widget dà il codice da incollare (senza chiavi) e invia i dati, che restano nel portachiavi del dispositivo. È iOS a decidere quando aggiornarli.
- **Computer**: ogni widget si apre in una finestrella dal vivo (`#mini/...`), che legge i dati dell'app e non li riscrive. Un Mac con macOS Sonoma o più recente può anche mostrare sulla scrivania i widget dell'iPhone. Lì in Parameter va scritto il nome seguito da `mac` (`Portafoglio mac`): il widget usa scritte vere e nessuno sfondo, perché macOS può togliere i colori.

- **Scrivania del Mac**: la pagina Widget, aperta dal Mac, crea un link a `scrivania.html` per [Plash](https://sindresorhus.com/plash), un'app gratuita. Chiavi e posizioni stanno nel link dopo il `#`: non arrivano a nessun sito, ma il link non va condiviso.

- **Apple Watch**: la pagina Apple Watch crea un link a `orologio.html`, da mettere in un comando rapido con l'azione "Mostra pagina web". Come per il Mac, chiavi e posizioni stanno nel link dopo il `#`. Con Scriptable lo stesso script risponde anche a Siri con un testo.

`js/disegno.js` contiene conti e disegno, uguali nell'app, in Scriptable e sulla scrivania; `js/raccolta.js` legge prezzi e storici fuori dall'app; `js/scriptable.js` gira solo in Scriptable, `js/scrivania.js` in `scrivania.html`, `js/orologio.js` in `orologio.html`. Se cambiano i dati inviati, aumentare `CODICE` in `js/disegno.js`: lo script chiederà di copiare di nuovo il codice.

## Fonti e limiti

| Dato | Fonte | Aggiornamento |
|---|---|---|
| Azioni ed ETF USA | Finnhub | in tempo reale, fino a 50 titoli insieme |
| Crypto | Binance | in tempo reale |
| Notizie | Finnhub | ogni 60 secondi, in inglese |
| Titoli flash e calendario economico | widget ufficiali Financial Juice | in tempo reale, senza chiave |
| Cambi | BCE via Frankfurter | una volta al giorno |
| Opzioni crypto (volatilità) | Deribit, senza chiave | ogni 10-60 secondi |
| Tassi a breve in dollari | Federal Reserve Bank of New York | ogni giorno lavorativo |
| Rendimenti dei Treasury | Federal Reserve H.15, tramite DBnomics | medie settimanali, con qualche settimana di ritardo |
| Tassi e curva dell'euro, titoli di Stato a 10 anni | Banca centrale europea | giornaliero; mensile per Euribor e decennali |
| Assistente (facoltativo) | API di Anthropic, con la chiave dell'utente | su richiesta |
| Mappamondo: aerei e rotte | FlyItalyADSB (chiave gratuita), CC BY-SA 4.0; compagnia da adsbdb | da 9 secondi (zona ingrandita) a circa 2 minuti (mondo), massimo 30 richieste al minuto |
| Mappamondo: treni, traghetti, pullman | Transitous (orari pubblici, dal vivo dove disponibili) | posizione calcolata, dati ogni 3-6 minuti |
| Mappamondo: movimento | "Dal vivo" mostra le posizioni di adesso; "Accelerato" è una previsione dei minuti successivi, da 15 a 180 volte più veloce | fino a 30 immagini al secondo, disegnate dalla scheda grafica |
| Mappamondo: navi | Fintraffic / digitraffic.fi, CC BY 4.0, solo Mar Baltico | ogni minuto |
| Storico | Twelve Data | 8 richieste al minuto, 800 al giorno |

- Indici, materie prime, obbligazioni e mercati esteri sono seguiti tramite ETF quotati a New York.
- Borsa Italiana e le altre borse europee in diretta richiedono un abbonamento a pagamento.
- Stagionalità e volatilità sono calcolate dall'app sullo storico della fonte.
- Il simulatore di PAC usa ipotesi scelte dall'utente per il futuro e prezzi mensili senza dividendi per il passato.
- Risk management (`js/rischio.js`): un anno di prezzi giornalieri convertiti nella valuta scelta, con i pesi di oggi. Livello da 1 a 7 dalle classi di volatilità dei fondi europei; titoli equivalenti = 1 / somma dei pesi al quadrato, con una stima per i fondi. I limiti sono salvati sul dispositivo e nel profilo.
- Spread, strategie, rischio, laboratorio e rapporto aziendale sono calcoli dell'app: valori teorici o basati sul passato.
- Senza la chiave di Claude l'assistente risponde solo con i dati dell'app, sul dispositivo. Con la chiave, la domanda e i dati necessari vanno ad Anthropic.
- I file Excel sono creati sul telefono e contengono i valori del momento.
- Avvisi (`js/segnali.js`): scattano solo ad app aperta. Prezzo e variazione del giorno a ogni quotazione; RSI a 14 giorni e incrocio con la media su chiusure giornaliere più il prezzo di adesso; notizie ogni 10 minuti e utili ogni 6 ore, solo se resta margine nella quota gratuita di Finnhub. Ciò che è già stato visto resta nel dispositivo, in `sestante.visti`.
- Valutazione (`js/analisi.js`, conti in `js/conti.js`): flussi di cassa per azione attualizzati, crescita scelta per cinque anni che poi scende fino a quella di lungo periodo. I bilanci USA danno flussi già al netto degli interessi, quindi la stima è il valore delle azioni. Tutte le ipotesi si possono cambiare.
- Economia dei Paesi: BCE (inflazione armonizzata, PIL, disoccupazione, debito dei Paesi europei) e, tramite DBnomics, BEA, ONS, Statistics Japan, OCSE e Fondo Monetario. I Paesi pubblicano con ritardi diversi e la data è accanto a ogni valore.
- Renko, Kagi e punto e figura: la misura di ogni passo nasce dall'escursione media delle ultime 20 barre, arrotondata. Ichimoku 9, 26, 52. Canale automatico: retta di regressione più e meno due scarti.
- Disegni a mano: salvati per titolo in `S.draw`, con data e prezzo, quindi restano al loro posto cambiando periodo.
- Utili e notizie sul grafico: date dai depositi SEC e dal calendario utili; i cerchi sono le sei giornate con il movimento più grande, non per forza causate dalle notizie mostrate.
- Due titoli: rapporto, differenza e regressione dei rendimenti sugli stessi giorni. Rotazione: forza rispetto al riferimento su 26 settimane e sua variazione in 4, calcolo proprio.
- Profilo di mercato: periodi di 30 minuti (un'ora per le crypto); la fascia centrale parte dal prezzo più visitato e si allarga fino al 70% dei periodi.
- Scheda di un Paese: titoli di Stato a 10 anni e tassi a 3 mesi da BCE e OCSE (fuori dall'euro l'OCSE può avere qualche mese di ritardo).
- Dashboard personali: `S.boards`, massimo 20 dashboard e 24 riquadri ciascuna; i dati importati vengono controllati prima dell'uso (`js/mie.js`).
- Forza delle valute: variazione media contro le altre sette, dai cambi giornalieri BCE. Stagionalità: chiusure mensili senza dividendi, con una prova statistica che tiene conto dei dodici mesi.
- Ottimizza e Contro un indice (`js/pesi.js`): un anno di prezzi con pesi positivi e un massimo per titolo; nessuna previsione dei rendimenti. L'indice è un fondo quotato negli USA.
- Diario (`js/diario.js`): costo medio ponderato con commissioni e cambio BCE del giorno. Non sostituisce i documenti del broker.
- I piani gratuiti sono per uso personale. I dati sono informativi, non consulenza finanziaria.

## Sviluppo

`python3 -m http.server` nella cartella, poi http://localhost:8000. Prima di ogni pubblicazione, a modifiche finite, esegui `node strumenti/versione.mjs`: aumenta di uno `V` in `sw.js` e `VER` in `js/store.js` e riscrive in `sw.js` l'impronta di ogni file. Se poi cambi ancora qualcosa, `node strumenti/versione.mjs impronte` rifà solo le impronte; `node strumenti/versione.mjs controlla` dice se è tutto in ordine. Un file nuovo va aggiunto all'elenco `F` in `sw.js`.

I testi sono scritti in italiano nel codice; `js/i18n.js` li traduce mentre compaiono, con i file di `js/lang` (stesso ordine in tutti). Un testo nuovo va aggiunto in fondo a ognuno dei quattro file, altrimenti resta in italiano nelle altre lingue.

Il profilo (`js/profilo.js`) resta sul dispositivo. Se l'utente lo sceglie, `js/sync.js` ne tiene una copia cifrata in un gist segreto del suo account GitHub e unisce le modifiche fatte su più dispositivi: serve una chiave con il solo permesso Gists, che resta sul dispositivo. La copia di sicurezza è cifrata con AES-GCM e una chiave ricavata dalla password con PBKDF2.

Librerie incluse: Lightweight Charts™ di TradingView (Apache 2.0) e IBM Plex Sans Condensed (OFL); per il mappamondo d3-geo, topojson-client e world-atlas (ISC), con i confini di Natural Earth e gli aeroporti di OurAirports; per l'assistente l'SDK ufficiale di Anthropic (Apache 2.0), caricato solo quando serve. Le licenze sono in `vendor` e `fonts`.

## Prossime mosse, grandi operatori e P/E nel tempo

Sono in `js/futuri.js`; il calcolo dei tassi è in `mosse()` dentro `js/conti.js`.

- **Prossime mosse sui tassi.** Stima ricavata dai titoli di Stato a breve: Treasury (Fed, via DBnomics, con qualche settimana di ritardo) e curva dell'area euro (BCE). Provata sul passato: Fed 54 riunioni giuste su 64, BCE 26 su 36, con dati di tre giorni prima. **Da aggiornare a mano:** le date delle riunioni in `CAL`, quando Fed e BCE pubblicano il calendario nuovo. Oggi arrivano a gennaio 2028 (Fed) e dicembre 2027 (BCE).
- **Grandi operatori.** Posizioni settimanali pubblicate dalla CFTC, senza chiave.
- **Guadagno del portafoglio** (`js/cambio.js`). Il costo usa il cambio BCE del giorno di acquisto, il valore quello di oggi. La data si scrive in Posizioni o arriva dal Diario; se manca, la pagina dice che l'effetto del cambio non è incluso.
- **Valutazione, avviso sugli investimenti.** Compare se nell'ultimo bilancio annuale gli investimenti, in rapporto ai ricavi, sono almeno 1,5 volte la media degli anni prima (da 2 a 5) e la superano di almeno 3 punti.
- **P/E nel tempo.** Multipli di fine trimestre da Finnhub, con la tua chiave.

## Velocità

I file dell'app e le ultime risposte delle fonti restano sul dispositivo. All'apertura compaiono subito gli ultimi dati visti, con il loro orario, e vengono sostituiti appena arrivano quelli nuovi. A ogni pubblicazione va aumentato il numero `V` in `sw.js` (vedi Sviluppo): senza, chi ha già l'app non riceve i file nuovi.

- **Dati ufficiali pronti prima.** La BCE risponde in 3-9 secondi. Qualche secondo dopo l'apertura l'app prepara in disparte tassi, inflazione, PIL e debito, al massimo ogni tre giorni e mai con il risparmio dati attivo.
- **Un anno di storico per i tuoi titoli.** Si scarica piano piano, solo quando la quota gratuita è libera. Il grafico a sei mesi usa la stessa richiesta di quello a un anno.
- **Borsa chiusa, niente richieste inutili.** Di notte e nel fine settimana prezzi e storico non cambiano: valgono quelli letti dopo la chiusura.
- **Aggiornamenti leggeri.** Si scaricano solo i file cambiati: ogni file ha la sua impronta in `F`, dentro `sw.js`, e quelli uguali passano dalla versione precedente. Un'impronta non aggiornata lascerebbe in uso il file vecchio: la scrive sempre `strumenti/versione.mjs`.
- **Prima visita.** La copia per l'uso senza rete si prepara dopo tre secondi e riusa i file già letti dalla pagina. I testi tradotti si chiedono subito, da `js/tema.js`.
- **Prima i prezzi che guardi.** La quota gratuita di Finnhub va prima ai titoli a schermo (fino a 50 richieste al minuto), poi agli altri (fino a 42). Un titolo che riceve scambi dal flusso dal vivo non viene richiesto di nuovo per cinque minuti; se il flusso si ferma, tornano le richieste periodiche.

## Licenza

Il codice di Blackglass ha licenza MIT (file `LICENSE`). Le librerie, i caratteri e i dati inclusi mantengono le loro licenze, in `vendor` e `fonts`.
