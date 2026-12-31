// Testi della scuola: glossario [termine, spiegazione, altri nomi] e percorsi guidati.
export const GLOSS = [
  ['Azione', 'Una piccola quota di una società. Chi la possiede partecipa ai risultati dell\'azienda e può ricevere dividendi.'],
  ['ETF', 'Un fondo che si compra e si vende in borsa come un\'azione e di solito copia un indice.', ['fondo quotato', 'fondi quotati']],
  ['Indice', 'La media di un gruppo di titoli, usata per misurare un mercato. L\'S&P 500 segue 500 grandi società USA.', ['indici']],
  ['Capitalizzazione', 'Quanto vale in borsa tutta la società: prezzo dell\'azione per numero di azioni.', ['market cap']],
  ['P/E', 'Prezzo diviso utile per azione: quanti anni di utili stai pagando. Alto vuol dire che il mercato si aspetta crescita, o che il titolo è caro.', ['pe', 'price earnings', 'rapporto prezzo utile']],
  ['Prezzo / ricavi', 'Il valore in borsa diviso le vendite di un anno. Utile per aziende che non fanno ancora utili.', ['p/s']],
  ['EV / EBITDA', 'Valore dell\'azienda, debiti compresi, diviso il guadagno operativo prima degli ammortamenti. Serve a confrontare società con debiti diversi.', ['ebitda']],
  ['ROE', 'Utile diviso patrimonio dei soci: quanto rende il capitale messo in azienda.', ['return on equity']],
  ['Margine netto', 'Quanto resta di utile ogni 100 euro di vendite.', ['margine']],
  ['Dividendo', 'La parte di utile distribuita agli azionisti. In percentuale si calcola sul prezzo attuale.', ['dividendi']],
  ['Utile per azione', 'L\'utile della società diviso il numero di azioni. È il dato più guardato quando escono i conti.', ['eps']],
  ['Trimestrale', 'I conti che le società quotate pubblicano ogni tre mesi.', ['trimestrali', 'conti']],
  ['Beta', 'Quanto un titolo si muove rispetto alla borsa. Con beta 1,5 tende a fare +1,5% quando la borsa fa +1%, e lo stesso in discesa.'],
  ['Volatilità', 'Quanto oscilla un prezzo, in percentuale annua. Più è alta, più i movimenti sono ampi in entrambe le direzioni.', ['volatile']],
  ['Volatilità implicita', 'Quella che si ricava dai prezzi delle opzioni: dice quanto movimento si aspetta il mercato.', ['dvol']],
  ['Correlazione', 'Dice se due titoli si muovono insieme: +1 sempre insieme, 0 senza legame, −1 in direzioni opposte.', ['correlazioni']],
  ['PAC', 'Piano di accumulo: investire una somma fissa a intervalli regolari, di solito ogni mese. Si compra un po\' a prezzi alti e un po\' a prezzi bassi.', ['piano di accumulo', 'accumulo']],
  ['Interesse composto', 'I guadagni restano investiti e producono altri guadagni. Con gli anni l\'effetto diventa sempre più forte.', ['capitalizzazione composta']],
  ['Costi annui', 'Quanto trattiene ogni anno un fondo, in percentuale. Anche differenze piccole pesano molto su periodi lunghi.', ['ter', 'spese correnti']],
  ['Diversificazione', 'Mettere insieme titoli che non si muovono allo stesso modo, per ridurre le oscillazioni del totale.', ['diversificare']],
  ['VaR', 'La perdita che in un periodo viene superata solo raramente, per esempio in 5 giorni su 100. Non dice quanto si può perdere nei casi peggiori.', ['value at risk', 'perdita possibile']],
  ['Calo massimo', 'La discesa più grande da un massimo al minimo successivo.', ['drawdown', 'max drawdown']],
  ['Indice di Sharpe', 'Rendimento diviso volatilità. Più è alto, più il rendimento è stato regolare rispetto al rischio.', ['sharpe']],
  ['Prova di stress', 'Una stima di quanto perderebbe il portafoglio se si ripetesse una crisi.', ['stress test']],
  ['Obbligazione', 'Un prestito a uno Stato o a una società: ricevi le cedole e alla scadenza il capitale, se chi l\'ha emessa può pagare.', ['obbligazioni', 'bond']],
  ['Cedola', 'L\'interesse periodico pagato da un\'obbligazione.', ['cedole']],
  ['Rendimento a scadenza', 'Quanto rende in un anno un\'obbligazione comprata a un certo prezzo e tenuta fino alla fine.', ['rendimento']],
  ['Duration', 'Quanto un\'obbligazione è sensibile ai tassi. Con duration 7, se i tassi salgono dell\'1% il prezzo scende di circa il 7%.'],
  ['Spread', 'La differenza tra due rendimenti. In Italia di solito è quella tra il titolo di Stato italiano a 10 anni e quello tedesco. Nei prezzi, è anche la distanza tra acquisto e vendita.', ['lo spread']],
  ['Z-spread', 'Lo spread calcolato su tutta la curva dei tassi, non solo sulla scadenza finale.'],
  ['Punto base', 'Un centesimo di punto percentuale: 100 punti base fanno 1%.', ['punti base', 'pb']],
  ['Curva dei rendimenti', 'I rendimenti dei titoli di Stato messi in fila per scadenza. Di solito sale. Quando è invertita, le scadenze brevi rendono più delle lunghe.', ['curva dei tassi', 'curva invertita']],
  ['BTP', 'Titolo di Stato italiano con scadenza oltre un anno e cedola fissa.'],
  ['Treasury', 'Titoli di Stato degli Stati Uniti.'],
  ['Fed', 'La banca centrale degli Stati Uniti. Decide i tassi a breve sul dollaro.', ['federal reserve']],
  ['BCE', 'La Banca centrale europea. Decide i tassi a breve sull\'euro.', ['banca centrale europea']],
  ['SOFR', 'Il tasso dei prestiti in dollari a un giorno garantiti da Treasury.'],
  ['€STR', 'Il tasso dei prestiti in euro a un giorno tra banche.', ['ester', 'estr']],
  ['Euribor', 'Il tasso a cui le banche europee si prestano denaro. Molti mutui variabili dipendono da questo.'],
  ['Inflazione', 'L\'aumento generale dei prezzi nel tempo.'],
  ['Opzione', 'Un contratto che dà il diritto, non l\'obbligo, di comprare o vendere un titolo a un prezzo già fissato.', ['opzioni']],
  ['Call', 'L\'opzione che dà il diritto di comprare. Guadagna valore se il prezzo sale.'],
  ['Put', 'L\'opzione che dà il diritto di vendere. Guadagna valore se il prezzo scende.'],
  ['Prezzo di esercizio', 'Il prezzo fissato nell\'opzione a cui potrai comprare o vendere.', ['strike', 'esercizio']],
  ['Greche', 'Misurano come cambia il valore di un\'opzione. Delta: con il prezzo. Gamma: quanto cambia il delta. Theta: con il passare dei giorni. Vega: con la volatilità.', ['delta', 'gamma', 'theta', 'vega', 'greca']],
  ['Libro degli ordini', 'Gli ordini di acquisto e vendita in attesa, prezzo per prezzo.', ['book', 'order book']],
  ['Volume', 'Quanto si è scambiato in un periodo.', ['volumi']],
  ['Media mobile', 'La media degli ultimi prezzi, ricalcolata ogni giorno. Aiuta a vedere la tendenza.', ['medie mobili', 'sma', 'ema']],
  ['RSI', 'Un indicatore da 0 a 100 sulla forza dei movimenti recenti. Sotto 30 il titolo è sceso molto in fretta, sopra 70 è salito molto in fretta.'],
  ['Candela', 'Mostra apertura, chiusura, massimo e minimo di un periodo. Il corpo è tra apertura e chiusura, le linee arrivano agli estremi.', ['candele', 'candlestick']],
  ['Andare al ribasso', 'Guadagnare se un prezzo scende, vendendo un titolo preso in prestito. La perdita può essere illimitata.', ['short', 'vendita allo scoperto']],
  ['IPO', 'La prima volta in cui una società vende le sue azioni in borsa.', ['quotazione in borsa']],
  ['Criptovaluta', 'Una moneta digitale scambiata su reti pubbliche, senza una banca centrale. Le oscillazioni sono molto ampie.', ['crypto', 'criptovalute']],
];
const st = (t, x, go, b) => ({ t, x, go, b }), qz = (q, a, ok, w) => ({ q, a, ok, w });
export const PATHS = [
  { k: 'inizio', n: 'Primi passi', d: 'Muoversi nell\'app', steps: [
    st('La barra dei comandi', ['In alto puoi scrivere un simbolo, un nome o un comando. Prova con AAPL, Bitcoin o EURUSD.', 'Puoi anche fare una domanda, per esempio "Come vanno i mercati?": risponde l\'assistente.']),
    st('La tua lista', ['In Lista tieni i titoli che segui. Da un titolo, tocca Aggiungi per metterlo in lista.'], '#lista', 'Apri la lista'),
    st('Il quadro del giorno', ['La Dashboard riunisce mercati, settori, titoli migliori e peggiori e notizie. È un buon punto di partenza ogni mattina.'], '#dashboard/quadro', 'Apri il quadro')], quiz: [
    qz('Dove scrivi per aprire un titolo?', ['Nella barra in alto', 'Nelle impostazioni', 'Nel portafoglio'], 0, 'La barra in alto accetta simboli, nomi, comandi e domande.'), qz('Cosa mostra la percentuale accanto a un\'azione?', ['Il dividendo', 'La variazione di oggi', 'Il rischio'], 1, 'È la variazione rispetto alla chiusura precedente. Per le crypto è sulle ultime 24 ore.')] },
  { k: 'macro', n: 'Mercati e tassi', d: 'Indici, banche centrali, spread', steps: [
    st('Gli indici', ['Un indice riassume un mercato. In Mercati vedi quelli principali, tramite fondi quotati che li copiano.'], '#mercati', 'Apri i mercati'),
    st('Le banche centrali', ['Fed e BCE decidono i tassi a breve. Quando salgono, prestiti e mutui costano di più e di solito le azioni soffrono.'], '#tassi', 'Apri i tassi'),
    st('La curva', ['La curva dei rendimenti di solito sale con la scadenza. Se si inverte, spesso il mercato teme un rallentamento.', 'Lo spread tra Italia e Germania misura quanto in più rende il titolo italiano a 10 anni.'], '#tassi', 'Guarda le curve')], quiz: [
    qz('Se i rendimenti salgono, il prezzo delle obbligazioni già emesse…', ['sale', 'scende', 'non cambia'], 1, 'I nuovi titoli rendono di più, quindi i vecchi valgono meno.'), qz('Uno spread di 150 punti base quanto fa?', ['15%', '1,5%', '0,15%'], 1, '100 punti base sono 1%.')] },
  { k: 'aziende', n: 'Leggere un\'azienda', d: 'Bilanci, multipli, stime', steps: [
    st('I conti', ['Il conto economico mostra vendite e utile, lo stato patrimoniale beni e debiti, i flussi di cassa il denaro entrato e uscito.'], '#titolo/AAPL/bilancio', 'Bilancio di Apple'),
    st('È cara o economica?', ['Il P/E da solo dice poco: va confrontato con aziende simili. Nel Rapporto trovi la differenza dalla mediana dei concorrenti.'], '#titolo/AAPL/rapporto', 'Rapporto di Apple'),
    st('Le attese', ['Quando escono i conti, il prezzo si muove soprattutto per la differenza tra utile riportato e stima.'], '#titolo/AAPL/utili', 'Utili e stime'),
    st('Trovare idee', ['Selezione titoli filtra le aziende per valutazione, dividendo, crescita e redditività.'], '#selezione', 'Apri la selezione')], quiz: [
    qz('Un\'azienda ha P/E 40, le concorrenti 20. Cosa puoi dire?', ['È sicuramente un cattivo affare', 'Il mercato la paga il doppio, forse per la crescita attesa', 'Fa il doppio degli utili'], 1, 'Un multiplo alto può essere giustificato dalla crescita, oppure no.'), qz('L\'utile cresce ma il titolo crolla. Perché può succedere?', ['Il risultato era sotto le attese', 'È un errore', 'Non può succedere'], 0, 'Conta il confronto con quello che gli investitori si aspettavano.')] },
  { k: 'reddito', n: 'Obbligazioni', d: 'Rendimento, duration, spread', steps: [
    st('Prezzo e rendimento', ['Se paghi meno di 100 un titolo che rimborsa 100, il rendimento supera la cedola. Se paghi di più, è inferiore.'], '#obbligazioni', 'Apri il calcolatore'),
    st('La sensibilità ai tassi', ['La duration dice di quanto si muove il prezzo quando cambiano i tassi. Scadenze lunghe, oscillazioni più ampie.'], '#spread', 'Prova uno scenario'),
    st('Quanto paga il rischio', ['Lo spread confronta il tuo titolo con un titolo di Stato di pari scadenza. Uno spread alto è un compenso per un rischio più alto.'], '#spread', 'Calcola uno spread')], quiz: [
    qz('Un titolo ha duration 8 e i tassi salgono dell\'1%. Il prezzo…', ['scende di circa l\'8%', 'sale di circa l\'8%', 'scende dell\'1%'], 0, 'Variazione circa uguale a meno duration per variazione dei tassi.'), qz('Uno spread molto alto di solito indica…', ['un regalo', 'un rischio maggiore', 'una scadenza breve'], 1, 'Chi presta vuole un premio per il rischio di non essere rimborsato.')] },
  { k: 'opzioni', n: 'Opzioni', d: 'Call, put, strategie', steps: [
    st('Call e put', ['Chi compra una call scommette sul rialzo, chi compra una put sul ribasso. Chi compra può perdere solo il premio pagato.', 'Chi vende incassa il premio, ma può perdere molto di più.'], '#opzioni', 'Valore di un\'opzione'),
    st('Combinare le gambe', ['Mettendo insieme più opzioni si limita la perdita o si punta su un intervallo di prezzi. Il grafico mostra guadagni e perdite alla scadenza.'], '#strategie', 'Prova una strategia'),
    st('La volatilità', ['Più il mercato si aspetta movimento, più le opzioni costano. La superficie mostra la volatilità per ogni prezzo e scadenza.'], '#dashboard/volatilita', 'Guarda la superficie')], quiz: [
    qz('Compri una call pagando 3. Quanto puoi perdere al massimo?', ['3', 'Senza limite', 'Il prezzo del titolo'], 0, 'Chi compra un\'opzione rischia solo il premio.'), qz('Il theta di un\'opzione comprata di solito è…', ['positivo', 'negativo', 'zero'], 1, 'Con il passare dei giorni l\'opzione perde valore.')] },
  { k: 'rischio', n: 'Rischio', d: 'Quanto puoi perdere', steps: [
    st('Il peso non è il rischio', ['Una piccola quota in un titolo molto volatile può portare gran parte del rischio. La schermata Rischio li mette a confronto.'], '#rischio', 'Apri il rischio'),
    st('Perdita possibile', ['Il VaR al 95% è la perdita giornaliera superata circa un giorno su venti. Non è la perdita massima.']),
    st('Prove di stress', ['Prova cosa accadrebbe con una crisi come quella del 2020. Se il risultato ti toglie il sonno, il portafoglio è troppo rischioso per te.'], '#rischio', 'Fai una prova')], quiz: [
    qz('VaR 95% di 200 euro al giorno significa che…', ['non perderai mai più di 200 euro', 'circa un giorno su venti puoi perdere più di 200 euro', 'perderai 200 euro al giorno'], 1, 'È una soglia superata ogni tanto, non un limite.'), qz('Quale coppia riduce di più il rischio?', ['Due titoli con correlazione 0,95', 'Due titoli con correlazione 0,1'], 1, 'Meno si muovono insieme, più si compensano.')] },
  { k: 'pac', n: 'Piano di accumulo', d: 'Investire a rate', steps: [
    st('Un po\' alla volta', ['Con un PAC investi una somma fissa ogni mese. Quando i prezzi scendono, la stessa rata compra di più.', 'Non elimina il rischio: anche un PAC può essere in perdita, soprattutto nei primi anni.'], '#pac', 'Simula un piano'),
    st('Tempo e costi', ['Il tempo conta più della rata: i guadagni producono altri guadagni. Anche i costi si accumulano, quindi prova a cambiare quelli annui e guarda la differenza.'], '#pac', 'Cambia i costi'),
    st('Guarda il passato', ['Prova lo stesso piano su un titolo vero e controlla quanto cambia il risultato partendo in mesi diversi.'], '#pac/passato', 'Prova sul passato')], quiz: [
    qz('Con la stessa rata, quando il prezzo scende…', ['compri più quote', 'compri meno quote', 'non compri'], 0, 'La somma è fissa, quindi a prezzi bassi ottieni più quote.'), qz('Un PAC garantisce di non perdere?', ['Sì', 'No'], 1, 'Riduce il rischio di partire nel momento sbagliato, ma il valore può scendere.')] },
  { k: 'quant', n: 'Analisi quantitativa', d: 'Provare un\'idea sui dati', steps: [
    st('Una regola chiara', ['Nel Laboratorio scegli una regola di acquisto e vendita e vedi cosa sarebbe successo negli ultimi anni.'], '#laboratorio', 'Apri il laboratorio'),
    st('Il confronto giusto', ['Una strategia va confrontata con il semplice comprare e tenere, costi compresi. Guarda anche il calo massimo, non solo il rendimento.']),
    st('Attenzione al caso', ['Provando tante combinazioni, qualcuna sembrerà ottima per fortuna. Fidati di più se funziona in entrambe le metà del periodo e con parametri vicini.'], '#laboratorio', 'Controlla la tabella')], quiz: [
    qz('Su 25 combinazioni una sola guadagna molto. Probabilmente…', ['hai trovato la regola perfetta', 'è un caso'], 1, 'Se i parametri vicini vanno male, il risultato è fragile.'), qz('Perché contano i costi per operazione?', ['Non contano', 'Tante operazioni possono mangiarsi il guadagno'], 1, 'Ogni entrata e uscita ha un costo.')] },
  { k: 'lavoro', n: 'Dati e condivisione', d: 'Excel, avvisi, assistente', steps: [
    st('Portare i dati in Excel', ['Puoi salvare prezzi, storico, bilanci, tassi e portafoglio in un file Excel, oppure copiare la lista per Google Fogli.'], '#esporta', 'Crea un file'),
    st('Condividere', ['Invia una scheda del titolo con WhatsApp, Messaggi o Mail. Il pulsante Condividi è anche nella pagina di ogni titolo.'], '#condividi', 'Prova'),
    st('Avvisi e assistente', ['Gli avvisi scattano mentre l\'app è aperta. All\'assistente puoi chiedere prezzi, confronti, utili e il significato dei termini.'], '#assistente', 'Apri l\'assistente')], quiz: [
    qz('I prezzi nel file Excel si aggiornano da soli?', ['Sì', 'No, sono quelli del momento in cui lo crei'], 1, 'Per prezzi che si aggiornano usa la tabella per Google Fogli.'), qz('Con l\'app chiusa gli avvisi funzionano?', ['Sì', 'No'], 1, 'iOS ferma le app web chiuse: per soglie importanti usa anche il tuo broker.')] },
];
