// Contenuti del pianoforte: una voce per tasto speciale.
// giorno è solo un numero che identifica la voce: quale tasto la suona è scritto
// in main.js (TASTI_PAOLO e TASTI_MUSICA).
// tipo: "musica" (curiosità sul pianoforte) oppure "paolo" (curiosità su Paolo).
// Le voci con daCompletare: true sono tracce da riscrivere con i tuoi ricordi:
// sostituisci il testo e togli la riga daCompletare.
// link è facoltativo: un brano su YouTube/Spotify da far ascoltare con quel tasto.
// oggetto e suono sono facoltativi (vedi OGGETTI_SPECIALI ed EFFETTI in main.js).
// foto è un file o una lista di file; fotoIntera: true le mostra senza ritagliarle.

const CONTENUTI = [
  {
    giorno: 1,
    tipo: "musica",
    titolo: "Piano e forte",
    testo:
      "Il pianoforte nasce a Firenze intorno al 1700, nella bottega di Bartolomeo Cristofori. Il nome completo era \"gravicembalo col piano e forte\": a differenza del clavicembalo, il suono cambiava a seconda di quanto forte si premeva il tasto.",
  },
  {
    giorno: 2,
    tipo: "musica",
    titolo: "88",
    testo:
      "Un pianoforte moderno ha 88 tasti: 52 bianchi e 36 neri. Vanno dal La più grave (circa 27,5 Hz) al Do più acuto (circa 4186 Hz), più di sette ottave.",
  },
  {
    giorno: 3,
    tipo: "paolo",
    titolo: "Bella Teo",
    oggetto: "disco",
    audio: "img/bella-teo.m4a",
    testo:
      "Questa non è la canzone di qualcun altro: l'ha scritta Paolo. Si chiama Bella Teo, e in un pianoforte pieno di musica non poteva mancare la sua. Disco d'oro, ovviamente.",
  },
  {
    giorno: 4,
    tipo: "musica",
    titolo: "Venti tonnellate",
    testo:
      "Le oltre 200 corde di un pianoforte a coda, tutte insieme, tirano sul telaio con una forza di circa 20 tonnellate. Per questo il telaio è in ghisa.",
  },
  {
    giorno: 5,
    tipo: "musica",
    titolo: "Una corda",
    testo:
      "Nei pianoforti a coda il pedale sinistro sposta di lato tutta la tastiera, di pochi millimetri. I martelletti colpiscono una corda in meno e il suono diventa più morbido. Negli spartiti si scrive ancora \"una corda\".",
  },
  {
    giorno: 6,
    tipo: "musica",
    titolo: "Tre corde per un tasto",
    testo:
      "Quasi tutti i tasti del pianoforte suonano tre corde insieme, accordate sulla stessa nota. Scendendo verso i bassi diventano due, poi una sola, più grossa e avvolta nel rame. Per questo le corde sono più di 200 e i tasti solo 88.",
  },
  {
    giorno: 7,
    tipo: "paolo",
    titolo: "Il momento del caffè",
    oggetto: "moka",
    suono: "caffe",
    testo:
      "In vacanza il caffè non si prende e basta: si annuncia. Paolo alza la mano ad artiglio, si guarda intorno con sospetto, fa una pausa lunghissima, abbassa la testa e finalmente lo dice. Questa moka ha imparato il rituale. Premi il pulsante e lasciale il tempo che serve.",
  },
  {
    giorno: 8,
    tipo: "musica",
    titolo: "La sedia di Glenn Gould",
    testo:
      "Glenn Gould suonava seduto su una sedia bassissima costruita da suo padre e la usò per tutta la carriera, anche quando era ormai sfondata. Nelle sue registrazioni lo si sente canticchiare mentre suona.",
  },
  {
    giorno: 9,
    tipo: "musica",
    titolo: "4'33\"",
    testo:
      "Nel 1952 il pianista David Tudor eseguì per la prima volta 4'33\" di John Cage: tre movimenti in cui non si suona nessuna nota. Tudor chiudeva e riapriva il coperchio della tastiera per segnare l'inizio di ogni movimento. La musica erano i rumori della sala.",
  },
  {
    giorno: 10,
    tipo: "paolo",
    titolo: "Frankie Frankuzzo",
    sottotitolo: "Matto, matto, mattissimo",
    oggetto: "gatto",
    suono: "miao",
    foto: "img/frankie.jpg",
    fotoAlt: "Frankie Frankuzzo, il gatto di Paolo, sdraiato su un cuscino rosso",
    testo:
      "Ecco Frankie Frankuzzo, il gatto di Paolo. Occhi azzurri, pelo da nuvola e l'aria di chi è il vero padrone di casa. Qui c'è la sua versione tascabile, coda compresa.",
  },
  {
    giorno: 11,
    tipo: "musica",
    titolo: "Lisztomania",
    testo:
      "Franz Liszt fu tra i primi a tenere concerti da solo, senza altri musicisti, e mise il pianoforte di profilo per farsi vedere dal pubblico. Il poeta Heinrich Heine chiamò \"Lisztomania\" l'isteria dei suoi fan.",
  },
  {
    giorno: 12,
    tipo: "musica",
    titolo: "Stonato apposta",
    testo:
      "Un accordatore non segue la matematica alla lettera: tira gli acuti un po' più su e lascia i bassi un po' più giù. Le corde del pianoforte sono rigide, e con le frequenze esatte le ottave suonerebbero stonate.",
  },
  {
    giorno: 13,
    tipo: "paolo",
    titolo: "Down by the Riverside",
    oggetto: "riva",
    audio: "img/riverside.m4a", // solo il ritornello, da 1:00 a 1:18; il brano intero è nel link
    link: "https://www.youtube.com/watch?v=ivhOm2HWFPY",
    testo:
      "Paolo non ha una canzone preferita in assoluto, ma questa è sicuramente tra quelle. Down by the Riverside è uno spiritual tradizionale americano, e questa è la versione di Willie Jones. Dice di posare la spada e lo scudo in riva al fiume. Eccoli.",
  },
  {
    giorno: 14,
    tipo: "musica",
    titolo: "Il pianoforte in dogana",
    testo:
      "Nell'inverno del 1838 Chopin era a Maiorca e aspettava il suo pianoforte Pleyel, fermo alla dogana di Palma. Arrivò a Valldemossa a gennaio, circa un mese prima della partenza. Su quel piccolo verticale finì i Preludi.",
  },
  {
    giorno: 15,
    tipo: "musica",
    titolo: "840 volte",
    testo:
      "Vexations di Erik Satie dura meno di un minuto, ma in cima allo spartito c'è l'indicazione di ripeterlo 840 volte. Nel 1963 John Cage organizzò la prima esecuzione integrale: una squadra di pianisti si diede il cambio per oltre 18 ore.",
  },
  {
    giorno: 16,
    tipo: "paolo",
    titolo: "L'ultimo modello",
    oggetto: "telefono",
    suono: "notifica",
    testo:
      "Paolo ha sempre l'ultimo iPhone. Non quello normale: il Pro, il Max, l'Ultra, quello con più fotocamere possibile. Qui c'è un modello che Apple non ha ancora annunciato. Lui ce l'ha già, ovviamente.",
  },
  {
    giorno: 17,
    tipo: "musica",
    titolo: "Le mani di Rachmaninov",
    testo:
      "Rachmaninov aveva mani enormi: si racconta che coprisse una tredicesima, da un Do al La dell'ottava sopra. Molti suoi accordi sono scomodi per pianisti con mani normali.",
  },
  {
    giorno: 18,
    tipo: "musica",
    titolo: "12.000 pezzi",
    testo:
      "Un pianoforte a coda Steinway è composto da circa 12.000 parti, quasi tutte montate a mano. Per costruirne uno serve circa un anno.",
  },
  {
    giorno: 19,
    tipo: "paolo",
    titolo: "Aria calda",
    oggetto: "phon",
    suono: "phon",
    testo:
      "A ogni festa arriva il momento: Paolo ha caldo, si toglie la maglietta e si spara il phon addosso, davanti a tutti, a bordo piscina. Questo è per le feste del prossimo anno. Cavo incluso.",
  },
  {
    giorno: 20,
    tipo: "musica",
    titolo: "La nota ribattuta",
    testo:
      "Nel 1821 Sébastien Érard brevettò il doppio scappamento: il martelletto è pronto a colpire di nuovo prima che il tasto sia tornato su del tutto. Senza quell'idea, che si usa ancora oggi nei pianoforti a coda, ribattere una nota velocissima sarebbe quasi impossibile.",
  },
  {
    giorno: 21,
    tipo: "musica",
    titolo: "97 tasti",
    testo:
      "Il Bösendorfer Imperial ha 97 tasti, nove più del normale, tutti nei bassi. L'idea fu di Ferruccio Busoni, che voleva le note più gravi dell'organo di Bach. I tasti bianchi in più sono neri, così il pianista non si perde.",
  },
  {
    giorno: 22,
    tipo: "musica",
    titolo: "Il pianoforte col paracadute",
    testo:
      "Durante la Seconda guerra mondiale Steinway costruì per i soldati americani dei piccoli pianoforti verticali verde oliva, i Victory Vertical. Alcuni arrivarono al fronte lanciati con il paracadute.",
  },
  {
    giorno: 23,
    tipo: "musica",
    titolo: "Il più vecchio del mondo",
    testo:
      "Il pianoforte più antico arrivato fino a noi è del 1720, lo costruì Bartolomeo Cristofori e si trova al Metropolitan Museum di New York. Di suoi ne restano tre: gli altri due sono a Roma e a Lipsia.",
  },
  {
    giorno: 24,
    tipo: "paolo",
    titolo: "Buon Natale, Paolo",
    testo:
      "Tanti auguri Paolino!\nChe il 2027 ti porti a raggiungere tutto quello che desideri ❤️\nTi voglio tanto bene\n\n- Marta",
  },
  {
    giorno: 25,
    tipo: "paolo",
    titolo: "Un sorriso smagliante",
    oggetto: "sorriso",
    suono: "sorriso",
    testo: "Questa immagine porta a un ricordo memorabile, quale?",
  },
  {
    giorno: 26,
    tipo: "paolo",
    titolo: "Bagno di notte",
    oggetto: "piscina",
    suono: "tuffo",
    foto: ["img/piscina-1.jpg", "img/piscina-2.jpg"],
    fotoIntera: true,
    fotoAlt: "Paolo di notte in piscina, appoggiato al bordo, che ride",
    testo: "Piscina, notte, sorriso a trentadue denti. Il costume? Non pervenuto.",
  },
  {
    giorno: 27,
    tipo: "paolo",
    titolo: "La piantina strategica",
    oggetto: "vaso",
    suono: "vaso",
    foto: "img/piantina.jpg",
    fotoIntera: true,
    fotoAlt: "Paolo a torso nudo sotto il portico, con un vaso di fiori viola davanti",
    testo: "Mai una piantina è stata messa in un punto così importante. Speriamo che nessuno la faccia cadere.",
  },
  {
    giorno: 28,
    tipo: "paolo",
    titolo: "My Time",
    oggetto: "orologio",
    audio: "img/festina.m4a", // solo "Festina, my time", la fine dello spot con Gerard Butler
    link: "https://www.youtube.com/watch?v=mNz4XqQ09Ok",
    testo: "Festina, My Time. Le lancette di questo segnano l'ora giusta, controlla pure.",
  },
  {
    giorno: 29,
    tipo: "paolo",
    titolo: "Alt!",
    oggetto: "alt",
    suono: "fischietto",
    testo:
      "Con il tuo solito impeccabile Storytelling, ci hai fatto morire dal ridere e ci hai regalato l'ennesima delle tue storie indimenticabili.\nL'unico suono che gli si addice è proprio questo.",
  },
];
