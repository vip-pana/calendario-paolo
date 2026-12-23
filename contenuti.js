// Contenuti del pianoforte: una voce per tasto speciale.
// giorno è solo un numero che identifica la voce: quale tasto la suona è scritto
// in main.js (TASTI_PAOLO e TASTI_MUSICA).
// tipo: "musica" (curiosità musicale) oppure "paolo" (curiosità su Paolo).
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
    titolo: "Il Miserere rubato",
    testo:
      "Nel 1770 Mozart, a 14 anni, ascoltò nella Cappella Sistina il Miserere di Allegri, che il Vaticano vietava di copiare. Tornato a casa lo trascrisse a memoria.",
  },
  {
    giorno: 6,
    tipo: "musica",
    titolo: "Chi era Elise?",
    testo:
      "Il manoscritto originale di Per Elisa di Beethoven è perduto. Molti studiosi pensano che fosse dedicato a Therese Malfatti e che \"Elise\" sia un errore di chi trascrisse il titolo nel 1867.",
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
    titolo: "La 440",
    testo:
      "Il La su cui si accordano le orchestre vibra a 440 Hz, standard fissato a Londra nel 1939. Verdi preferiva un La a 432 Hz, che ancora oggi si chiama \"La verdiano\".",
  },
  {
    giorno: 13,
    tipo: "paolo",
    titolo: "Down by the Riverside",
    oggetto: "tromba",
    youtube: "ivhOm2HWFPY",
    link: "https://www.youtube.com/watch?v=ivhOm2HWFPY",
    testo:
      "Paolo non ha una canzone preferita in assoluto, ma questa è sicuramente tra quelle. Down by the Riverside è uno spiritual tradizionale americano, e questa è la versione di Willie Jones. Alza il volume e guarda la tromba.",
  },
  {
    giorno: 14,
    tipo: "musica",
    titolo: "Il cuore di Chopin",
    testo:
      "Chopin morì a Parigi nel 1849 ed è sepolto al Père-Lachaise. Il suo cuore invece, per sua volontà, fu riportato in Polonia dalla sorella ed è murato in un pilastro della chiesa di Santa Croce a Varsavia.",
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
    titolo: "Lo strumento segreto",
    testo:
      "Nel 1891 Čajkovskij scoprì a Parigi la celesta, uno strumento a tastiera nuovissimo. Lo fece arrivare in Russia in segreto, perché nessun altro compositore lo usasse prima di lui, e lo mise nella Danza della Fata Confetto dello Schiaccianoci.",
    link: "https://www.youtube.com/results?search_query=dance+of+the+sugar+plum+fairy+celesta",
  },
  {
    giorno: 21,
    tipo: "musica",
    titolo: "Stille Nacht",
    testo:
      "Astro del ciel nasce in Austria, a Oberndorf, la vigilia di Natale del 1818. Franz Xaver Gruber la scrisse per due voci e chitarra: si racconta che l'organo della chiesa fosse rotto.",
  },
  {
    giorno: 22,
    tipo: "musica",
    titolo: "Jingle Bells nello spazio",
    testo:
      "Il 16 dicembre 1965 gli astronauti della Gemini 6 dissero al controllo missione di aver avvistato un \"oggetto non identificato\" vestito di rosso. Poi suonarono Jingle Bells con un'armonica e dei campanelli portati a bordo di nascosto. Fu la prima canzone suonata nello spazio.",
  },
  {
    giorno: 23,
    tipo: "musica",
    titolo: "Tu scendi dalle stelle",
    testo:
      "La scrisse Sant'Alfonso Maria de' Liguori, secondo la tradizione a Nola nel dicembre 1754. La prima versione era in napoletano e si intitolava Quanno nascette Ninno.",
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
    suono: "acqua",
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
    youtube: "mNz4XqQ09Ok",
    link: "https://www.youtube.com/watch?v=mNz4XqQ09Ok",
    testo: "Festina, My Time. Le lancette di questo segnano l'ora giusta, controlla pure.",
  },
];
