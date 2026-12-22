/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const it: LanguageWords = {
  chapters: {
    firstChords: { description: "Suona più note insieme", title: "Primi accordi" },
    firstSounds: {
      description: "Mettiti comodamente e suona le tue prime note",
      title: "Primi suoni",
    },
    firstTune: {
      description: "Note lunghe e corte, e una melodia di Beethoven",
      title: "Prime melodie",
    },
    inTime: { description: "Tieni il ritmo, dal lento al veloce", title: "A tempo" },
    more: {
      description: "Gli ultimi suoni che mancano per le grandi canzoni",
      title: "Altri suoni",
    },
    twoThings: { description: "Nuovi movimenti che aprono altre canzoni", title: "Più in là" },
    wholePiece: {
      description: "Dalla prima nota all’ultima, da condividere",
      title: "Canzoni intere",
    },
  },
  course: "Dalle tue prime note a brani interi, pochi minuti alla volta",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
        },
        "first-sound": {
          body: {
            picture: "Una mano curva sull’estremità di un archetto",
            text: "Tieni l’archetto come un uccellino. Lascia andare le spalle.",
            title: "Tienilo con leggerezza",
          },
          newThing: {
            text: "La linea più spessa è la tua corda più spessa. Un cerchio vuoto vuol dire nessun dito.",
            title: "Una nota",
          },
        },
        "fourth-note": {
          body: {
            text: "Se suona un po’ stonato, sposta il dito appena appena.",
            title: "Fidati dell’orecchio",
          },
        },
        leaps: {
          body: {
            text: "Per cambiare corda tutto il braccio si inclina un po’. L’archetto resta dritto.",
            title: "Inclina il braccio",
          },
        },
        "long-and-short": {
          body: {
            text: "Muovilo piano sulle note lunghe, così dura fino alla fine.",
            title: "Risparmia archetto",
          },
        },
        "second-note": {
          body: {
            text: "Tira l’archetto piano e in piano. Il suo peso basta a fare il suono.",
            title: "Una linea dritta",
          },
          newThing: {
            text: "I numeri sono le tue dita, contate dall’indice.",
            title: "Una seconda nota",
          },
        },
        "third-note": {
          body: {
            text: "Atterrano come martelletti, poi si rilassano.",
            title: "Lascia cadere le dita",
          },
        },
        "two-per-beat": {
          body: {
            text: "Le note veloci vogliono solo un tratto corto, vicino al centro.",
            title: "Meno archetto",
          },
        },
      },
      prompt: "Suona quello che vedi.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
        },
        "fifth-note": {
          body: {
            text: "All’inizio le labbra stanche sono normali. Fai una breve pausa quando ti serve.",
            title: "Riposa le labbra",
          },
        },
        "first-sound": {
          body: {
            picture: "Una persona soffia nel bocchino, vista di lato",
            text: "Chiudi le labbra e soffia finché vibrano. Poi fai lo stesso nel bocchino.",
            title: "Prima fai vibrare le labbra",
          },
        },
        leaps: {
          body: {
            text: "Soffia più veloce per salire. Premere di più sulle labbra non aiuta.",
            title: "Aria più veloce, nota più acuta",
          },
        },
        "long-and-short": {
          body: {
            text: "Soffia per tutta la nota, fino alla sua fine.",
            title: "Fai scorrere l’aria",
          },
        },
        "second-note": {
          body: {
            text: "Riempi la pancia, con le spalle ferme. Tanta aria dà un suono pieno.",
            title: "Respira con la pancia",
          },
        },
        "third-note": {
          body: {
            text: "La stessa posizione della mano può dare più note. Labbra più veloci ne danno una più acuta.",
            title: "Scelgono le labbra",
          },
        },
        "two-per-beat": {
          body: {
            text: "La lingua fa partire ogni nota mentre l’aria continua a uscire.",
            title: "Di’ “ta-ta”",
          },
        },
      },
      prompt: "Suona quello che vedi.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
        },
        "first-chord": {
          body: {
            text: "Appoggiale sulle punte. All’inizio i polpastrelli sensibili sono normali, il dolore no.",
            title: "Curva le dita",
          },
          newThing: {
            text: "La linea più spessa è la tua corda più spessa e un cerchio vuoto vuol dire nessun dito. I numeri sono le tue dita, contate dall’indice.",
            title: "Più note insieme",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Una persona seduta con lo strumento su una gamba, una mano sul manico e l’altra sopra le corde",
            text: "Siediti con la schiena dritta e accosta lo strumento a te. Lascia andare le spalle.",
            title: "Appoggialo sulla gamba",
          },
          newThing: {
            text: "La linea più spessa è la tua corda più spessa e un cerchio vuoto vuol dire nessun dito. I numeri sono le tue dita, contate dall’indice.",
            title: "Tre note",
          },
        },
        "fourth-note": {
          body: {
            text: "Tienilo rilassato dietro il manico. Una mano tesa si stanca presto.",
            title: "Pollice morbido",
          },
        },
        leaps: {
          body: {
            text: "La mano che pizzica resta vicina. Bastano movimenti piccoli.",
            title: "Pizzica piano",
          },
        },
        steady: {
          body: {
            text: "Resta vicino alla barretta di metallo davanti al dito. Lì serve meno forza.",
            title: "Premi con i polpastrelli",
          },
        },
        strum: {
          body: {
            text: "Tienilo sciolto. Il suo peso fa quasi tutto il lavoro.",
            title: "Lascia cadere il braccio",
          },
        },
      },
      prompt: "Suona quello che vedi.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
        },
        "first-chord": {
          body: {
            text: "Premi i tasti nello stesso istante, come se fossero uno solo.",
            title: "Tutti insieme",
          },
        },
        "first-notes": {
          body: {
            picture: "Una mano con le dita curve sui tasti",
            text: "Siediti con la schiena dritta e fai finta di tenere una pallina. Tieni i polsi sciolti.",
            title: "Curva le dita",
          },
          newThing: { text: "I numeri sono le tue dita, contate dal pollice.", title: "Tre note" },
        },
        "four-chords": {
          newThing: {
            text: "Con questo hai gli accordi di centinaia di canzoni.",
            title: "L’ultimo dei quattro",
          },
        },
        leaps: {
          body: {
            text: "Tieni le dita vicino ai tasti, anche quando salti.",
            title: "Resta vicino",
          },
        },
        "sixth-note": {
          newThing: { text: "Apri un po’ la mano per raggiungerla.", title: "Un passo in più" },
        },
        steady: {
          body: {
            text: "Tieni giù il tasto fino alla prossima nota. Se lo lasci, il suono si ferma.",
            title: "Premi e resta",
          },
        },
        strum: {
          canDo: "Suonare un accordo su ogni battito",
          newThing: {
            text: "Ogni accordo cade su un battito, come un passo.",
            title: "Uno, due, tre, quattro",
          },
          skill: "Accordi a tempo",
          title: "Tieni il ritmo",
        },
        "strum-twice": {
          bridge: { text: "Resta vicino ai tasti e rimbalza un po’.", title: "Polso sciolto" },
          canDo: "Suonare un accordo due volte in un battito",
          newThing: {
            text: "Il battito resta uguale. L’accordo suona due volte.",
            title: "Due per battito",
          },
          result: "Un rimbalzo leggero fa camminare la canzone.",
          skill: "Accordi veloci",
          title: "Due accordi per battito",
        },
      },
      prompt: "Suona quello che vedi.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Cantare Amazing Grace" },
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
          canDo: "Cantare più melodie di fila",
        },
        "fifth-note": {
          body: {
            text: "Tieni la mandibola sciolta. Se senti stringere, canta più piano.",
            title: "In alto senza spingere",
          },
        },
        "first-notes": {
          body: {
            picture: "Una persona canta in piedi, ben dritta, con una mano sul basso ventre",
            text: "Riempi la pancia, con le spalle ferme. Non serve mai spingere.",
            title: "Schiena dritta, respiro basso",
          },
          bridge: {
            text: "Canticchia una nota comoda e partiamo da lì.",
            title: "Comincia dove ti viene facile",
          },
          canDo: "Cantare tre note e l’inizio di una melodia",
          newThing: {
            text: "Ognuna è un po’ più grave di quella prima. Prima ascolta, poi ricantala.",
            title: "Tre note",
          },
        },
        "happy-birthday": { canDo: "Cantare Tanti auguri a te" },
        "jingle-bells": { canDo: "Cantare il ritornello di Jingle Bells" },
        leaps: {
          body: {
            text: "Immagina la prossima nota, poi raggiungila.",
            title: "Sentila prima di cantarla",
          },
        },
        "long-and-short": {
          body: {
            text: "Prendi aria in silenzio dove la melodia si ferma.",
            title: "Respira tra le frasi",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Cantare una breve melodia dall’inizio alla fine" },
        "next-notes": { canDo: "Cantare l’inizio di Tanti auguri a te" },
        "ode-in-time": { canDo: "Cantare una melodia intera a tempo" },
        "ode-to-joy": { canDo: "Cantare l’Inno alla gioia" },
        saints: { canDo: "Cantare When the Saints Go Marching In" },
        steady: {
          body: {
            text: "Apri la bocca e lascia uscire l’aria fino alla fine.",
            title: "Canta “ah”",
          },
        },
        twinkle: { canDo: "Cantare Brilla, brilla, stellina" },
        "twinkle-in-time": { canDo: "Cantare la stessa melodia piano e poi più veloce" },
        "two-per-beat": {
          body: { text: "Così le note veloci restano chiare e facili.", title: "Canta “la-la-la”" },
        },
      },
      prompt: "Canta quello che vedi.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Se qualcosa ti sfugge, vai avanti. Quasi nessuno se ne accorge.",
            title: "Fai un bel respiro",
          },
        },
        "fifth-note": {
          body: {
            text: "All’inizio le labbra stanche sono normali. Fai una breve pausa quando ti serve.",
            title: "Riposa le labbra",
          },
        },
        "first-sound": {
          body: {
            picture: "Una persona suona con lo strumento alle labbra e tutte e due le mani sopra",
            text: "Respira con la pancia e soffia piano. Morbido e regolare è meglio che forte.",
            title: "Un soffio dolce e regolare",
          },
        },
        leaps: {
          body: {
            text: "Certi salti muovono molte dita. Falle andare tutte nello stesso istante.",
            title: "Muovile insieme",
          },
        },
        "long-and-short": {
          body: {
            text: "Soffia per tutta la nota, fino alla sua fine.",
            title: "Fai scorrere l’aria",
          },
        },
        "second-note": {
          body: {
            text: "Usa la parte morbida delle dita. Anche la più piccola fessura cambia il suono.",
            title: "Niente fessure",
          },
        },
        "third-note": {
          body: {
            text: "Lasciale sospese appena sopra il loro posto. I movimenti grandi ti rallentano.",
            title: "Dita vicine",
          },
        },
        "two-per-beat": {
          body: {
            text: "La lingua fa partire ogni nota mentre l’aria continua a uscire.",
            title: "Di’ “ta-ta”",
          },
        },
      },
      prompt: "Suona quello che vedi.",
    },
  },
  instruments: {
    accordion: { aliases: ["fisarmonica a piano", "fisarmonica a tasti"], name: "Fisarmonica" },
    altoSax: {
      aliases: ["sassofono contralto", "sax", "sassofono", "sax alto"],
      name: "Sax contralto",
    },
    bassGuitar: { aliases: ["basso", "chitarra basso"], name: "Basso elettrico" },
    bassoon: { aliases: [], name: "Fagotto" },
    cello: { aliases: ["cello"], name: "Violoncello" },
    clarinet: { aliases: [], name: "Clarinetto" },
    doubleBass: { aliases: [], name: "Contrabbasso" },
    flute: {
      aliases: ["flauto traversiere", "flauto da concerto", "flauto"],
      name: "Flauto traverso",
    },
    frenchHorn: { aliases: ["corno"], name: "Corno francese" },
    guitar: {
      aliases: ["chitarra acustica", "chitarra elettrica", "chitarra classica"],
      name: "Chitarra",
    },
    mandolin: { aliases: [], name: "Mandolino" },
    oboe: { aliases: [], name: "Oboe" },
    piano: { aliases: ["piano", "tastiera", "pianoforte digitale"], name: "Pianoforte" },
    piccolo: { aliases: ["flauto piccolo"], name: "Ottavino" },
    sopranoSax: { aliases: ["sassofono soprano"], name: "Sax soprano" },
    tenorSax: { aliases: ["sassofono tenore"], name: "Sax tenore" },
    trombone: { aliases: ["trombone a coulisse"], name: "Trombone" },
    trumpet: { aliases: [], name: "Tromba" },
    tuba: { aliases: ["basso tuba"], name: "Tuba" },
    ukulele: { aliases: ["uke"], name: "Ukulele" },
    viola: { aliases: [], name: "Viola" },
    violin: { aliases: [], name: "Violino" },
    voice: { aliases: ["cantare", "voce"], name: "Canto" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Questa melodia è più bella quando nessuno corre.", title: "Lenta e dolce" },
      canDo: "Suonare Amazing Grace",
      newThing: {
        text: "Questa dondola a gruppi di tre: uno, due, tre.",
        title: "Ascolta la prima metà",
      },
      result: "È nelle melodie lente che il tuo suono cresce.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: {
        text: "Gli altri seguono le tue note regolari.",
        title: "Sei tu che tieni tutto insieme",
      },
      canDo: "Suonare la parte grave di una canzone",
      newThing: { text: "Queste note reggono la canzone da sotto.", title: "La parte grave" },
      result: "È questa parte che tiene insieme una band.",
      skill: "La linea di basso",
      title: "La linea di basso",
    },
    "change-in-time": {
      bridge: {
        text: "Continua a contare mentre le dita si muovono.",
        title: "Usa il battito vuoto",
      },
      canDo: "Cambiare accordo senza perdere il ritmo",
      newThing: {
        text: "Il battito vuoto è lì per il tuo cambio.",
        title: "Un battito per muoverti",
      },
      result: "Tenere il ritmo vale più di un accordo perfetto.",
      skill: "Cambio a tempo",
      title: "Cambia a tempo",
    },
    "chord-song": {
      bridge: {
        text: "Senti la melodia nella testa mentre suoni gli accordi.",
        title: "La melodia, poi i suoi accordi",
      },
      canDo: "Suonare gli accordi di una canzone",
      newThing: {
        text: "Due accordi sostengono la melodia che conosci già.",
        title: "L’altra metà della canzone",
      },
      result: "Con questi accordi qualcuno può già cantare.",
      skill: "Accordi di una canzone",
      title: "Accordi per una melodia",
    },
    concert: {
      bridge: { text: "Invita qualcuno ad ascoltare, se ti va.", title: "Quattro melodie di fila" },
      canDo: "Suonare più melodie di fila",
      result: "Quattro melodie di fila sono un concerto.",
      skill: "Un piccolo concerto",
      title: "Il tuo primo concerto",
    },
    "fifth-note": {
      bridge: { text: "Sali, girati e torna giù.", title: "Tutte e cinque di fila" },
      canDo: "Salire di cinque note e tornare giù",
      newThing: { text: "È l’ultima che manca per una melodia famosa.", title: "Una quinta nota" },
      result: "Cinque note bastano per centinaia di melodie.",
      skill: "Cinque note",
      title: "Cinque note",
    },
    "first-chord": {
      bridge: {
        text: "La musica aspetta che le dita trovino il loro posto.",
        title: "Prenditi tutto il tempo che ti serve",
      },
      canDo: "Suonare il tuo primo accordo",
      newThing: {
        text: "Insieme formano un accordo. Metti un dito alla volta.",
        title: "Più note insieme",
      },
      result: "Ogni giorno le dita trovano l’accordo più in fretta.",
      skill: "Primo accordo",
      title: "Il tuo primo accordo",
    },
    "first-notes": {
      bridge: {
        text: "Fai con calma. Zoonk ti aspetta.",
        title: "Tieni lo schermo dove puoi vederlo",
      },
      canDo: "Suonare tre note e l’inizio di una melodia",
      newThing: { text: "Ognuna ha il suo posto. Prima ascolta, poi trovala.", title: "Tre note" },
      result: "Queste tre note sono l’inizio di una vera melodia.",
      skill: "Prime note",
      title: "Le tue prime note",
    },
    "first-sound": {
      bridge: {
        text: "Fai con calma. Zoonk ti aspetta.",
        title: "Tieni lo schermo dove puoi vederlo",
      },
      canDo: "Fare un suono lungo e regolare",
      newThing: { text: "Ascoltala una volta. È il suono da cercare.", title: "Una nota" },
      result: "Si comincia sempre da un solo suono lungo.",
      skill: "Primo suono",
      title: "Il tuo primo suono",
    },
    "four-chords": {
      bridge: { text: "Dopo l’ultimo accordo, ricomincia dal primo.", title: "In tondo" },
      canDo: "Fare il giro di quattro accordi e ricominciare",
      newThing: {
        text: "Centinaia di canzoni girano intorno a questi quattro accordi.",
        title: "I quattro famosi",
      },
      result: "Comincerai a sentire questi quattro accordi dappertutto.",
      skill: "Quattro accordi in giro",
      title: "Quattro accordi, centinaia di canzoni",
    },
    "fourth-chord": {
      bridge: { text: "Vai piano quanto vuoi.", title: "Tre accordi di fila" },
      canDo: "Passare per tre accordi di fila",
      newThing: { text: "Fai con calma. Un dito dopo l’altro.", title: "Ancora una forma" },
      result: "Ogni volta che ci torni, la forma viene più in fretta.",
      skill: "Un quarto accordo",
      title: "Un quarto accordo",
    },
    "fourth-note": {
      bridge: {
        text: "La nota nuova viene prima da sola, poi accanto a una che conosci.",
        title: "Su e poi giù",
      },
      canDo: "Salire di quattro note e tornare giù",
      newThing: { text: "Viene subito dopo le tre che conosci.", title: "Una quarta nota" },
      result: "Quasi tutte le melodie vanno così, passo dopo passo.",
      skill: "Una quarta nota",
      title: "Un’altra nota",
    },
    "happy-birthday": {
      bridge: { text: "Imparala a pezzi, poi tieni il ritmo.", title: "Per la prossima festa" },
      canDo: "Suonare Tanti auguri a te",
      newThing: {
        text: "Questa la sai a memoria. Il salto grande viene dopo.",
        title: "Ascolta la prima metà",
      },
      result: "C’è sempre un compleanno in arrivo.",
      skill: "Tanti auguri a te",
      title: "Tanti auguri a te",
    },
    "hold-and-rest": {
      bridge: { text: "Un battito in silenzio dura quanto ogni altro.", title: "Conta gli spazi" },
      canDo: "Tenere le note lunghe e tacere nelle pause",
      newThing: {
        text: "Una pausa è un battito senza suono. Continua a contare.",
        title: "Anche il silenzio conta",
      },
      result: "Anche il silenzio fa parte della musica.",
      skill: "Note lunghe e pause",
      title: "Tieni e riposa",
    },
    "jingle-bells": {
      bridge: { text: "La prima metà torna con un finale nuovo.", title: "Metà, poi tutta" },
      canDo: "Suonare il ritornello di Jingle Bells",
      newThing: {
        text: "La riconoscerai subito. Le bastano cinque note.",
        title: "Ascolta la prima metà",
      },
      result: "Le stesse note tornano sempre. Per questo resta in testa.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Oggi non c’è niente di nuovo da trovare. Cambia solo l’ordine.",
        title: "Stesse note, altro ordine",
      },
      canDo: "Saltare una nota e arrivare su quella giusta",
      newThing: {
        text: "Vai dalla prima nota all’ultima. Guarda prima di muoverti.",
        title: "Sopra quella di mezzo",
      },
      result: "Le melodie saltano così di continuo.",
      skill: "Saltare una nota",
      title: "Salta una nota",
    },
    leaps: {
      bridge: {
        text: "Tieni gli occhi sulla prossima nota, non su questa.",
        title: "Guarda avanti",
      },
      canDo: "Saltare da una nota grave a una acuta",
      newThing: {
        text: "Queste note non sono vicine. Guarda la prossima prima di lasciare questa.",
        title: "A salti",
      },
      result: "Guardare avanti fa sembrare i salti più piccoli.",
      skill: "Salti più grandi",
      title: "Salti più grandi",
    },
    "left-hand": {
      bridge: { text: "Può sembrare goffo. È normale.", title: "La mano destra può riposare" },
      canDo: "Suonare una melodia con la mano sinistra",
      newThing: {
        text: "È la stessa melodia, con l’altra mano. Comincia dal dito medio.",
        title: "L’altra mano",
      },
      result: "Ogni mano impara con i suoi tempi.",
      skill: "Mano sinistra",
      title: "La tua mano sinistra",
    },
    "long-and-short": {
      bridge: {
        text: "Le corte passano subito. Le lunghe se la prendono comoda.",
        title: "Lascia durare le lunghe",
      },
      canDo: "Dare il giusto tempo alle note lunghe e corte",
      newThing: {
        text: "È una vecchia canzone francese. Alcune note durano il doppio delle altre.",
        title: "Ascoltala una volta",
      },
      result: "Le note lunghe fanno respirare la melodia.",
      skill: "Note lunghe e corte",
      title: "Note lunghe e corte",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "Il finale viene prima, da solo.", title: "Dall’inizio alla fine" },
      canDo: "Suonare una breve melodia dall’inizio alla fine",
      newThing: {
        text: "Forse l’hai già cantata. Conosci già tutte le note.",
        title: "Ascoltala una volta",
      },
      result: "Una melodia intera, dalla prima nota all’ultima.",
      skill: "Prima melodia",
      title: "La tua prima melodia",
    },
    "more-notes": {
      bridge: {
        text: "Viene prima da sola, poi tra quelle che conosci.",
        title: "La nuova con le altre",
      },
      canDo: "Aggiungere una nota nuova a quelle che conosci",
      newThing: { text: "Sta accanto a una che conosci già.", title: "Una nota nuova" },
      result: "Ogni nota nuova apre la porta ad altre melodie.",
      skill: "Una nota nuova",
      title: "Una nota nuova",
    },
    "next-notes": {
      bridge: {
        text: "L’ultima parte è l’inizio di Tanti auguri a te.",
        title: "Una canzone che tutti conoscono",
      },
      canDo: "Suonare l’inizio di Tanti auguri a te",
      newThing: {
        text: "Dopo questa parte hai tutte le note delle prossime melodie.",
        title: "Ci siamo quasi",
      },
      result: "Tutte le note delle prossime melodie ora ci sono.",
      skill: "Inizio di Tanti auguri",
      title: "L’inizio di Tanti auguri",
    },
    "ode-in-time": {
      bridge: { text: "Se ti sfugge una nota, rientra su quella dopo.", title: "Vai avanti" },
      canDo: "Suonare una melodia intera a tempo",
      newThing: {
        text: "La prima nota resta un po’ di più. La seconda è veloce.",
        title: "Una lunga, una corta",
      },
      result: "Andare avanti è ciò che la rende musica.",
      skill: "Una melodia a tempo",
      title: "Inno alla gioia, a tempo",
    },
    "ode-to-joy": {
      bridge: {
        text: "Le due metà sono quasi uguali. Cambia solo il finale.",
        title: "Metà, metà, poi tutta",
      },
      canDo: "Suonare l’Inno alla gioia",
      newThing: {
        text: "La melodia di Beethoven usa solo le cinque note che conosci.",
        title: "Ascolta la prima metà",
      },
      result: "Questa melodia emoziona da duecento anni.",
      skill: "Inno alla gioia",
      title: "Inno alla gioia",
    },
    "on-the-beat": {
      bridge: {
        text: "Conta fino a quattro ed entra. Se ne perdi una, prendi la prossima.",
        title: "Ora la musica cammina",
      },
      canDo: "Seguire un ritmo regolare",
      newThing: {
        text: "Ogni nota cade su un battito, come un passo.",
        title: "Uno, due, tre, quattro",
      },
      result: "Un ritmo regolare fa battere il piede.",
      skill: "Tenere il ritmo",
      title: "Tieni il ritmo",
    },
    saints: {
      bridge: { text: "Imparala piano, poi tieni il ritmo.", title: "Una canzone per marciare" },
      canDo: "Suonare When the Saints Go Marching In",
      newThing: {
        text: "Le stesse poche note aprono una frase dopo l’altra.",
        title: "Ascolta la prima metà",
      },
      result: "Le bande di strada marciano con questa canzone da cento anni.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "Un cambio tranquillo vale più di uno veloce.",
        title: "Un accordo, poi l’altro",
      },
      canDo: "Passare da un accordo all’altro",
      newThing: { text: "Guarda dove va ogni dito prima di muoverti.", title: "Una forma nuova" },
      result: "I cambi lenti di oggi saranno veloci domani.",
      skill: "Cambio di accordi",
      title: "Un secondo accordo",
    },
    "second-note": {
      bridge: { text: "Prenditi tempo tra le due. Non c’è fretta.", title: "Una, poi l’altra" },
      canDo: "Passare da una nota all’altra",
      newThing: {
        text: "Guarda che cosa cambia e che cosa resta fermo.",
        title: "Una seconda nota",
      },
      result: "Ogni melodia è fatta di passaggi come questo.",
      skill: "Due note",
      title: "Due note",
    },
    "sixth-note": {
      bridge: {
        text: "L’ultima parte è l’inizio di Brilla, brilla, stellina.",
        title: "Apre una nuova melodia",
      },
      canDo: "Raggiungere una sesta nota e tornare",
      newThing: { text: "Viene subito dopo le cinque che conosci.", title: "Un passo in più" },
      result: "In sei note stanno alcune delle melodie più famose.",
      skill: "Una sesta nota",
      title: "Una sesta nota",
    },
    steady: {
      bridge: {
        text: "Dai a ogni nota lo stesso tempo e la stessa forza.",
        title: "Oggi va bene andare piano",
      },
      canDo: "Mantenere lo stesso suono da una nota all’altra",
      newThing: {
        text: "Lascia durare ogni nota. La prossima comincia quando finisce.",
        title: "Lungo e uguale",
      },
      result: "Le note regolari suonano bene a ogni velocità.",
      skill: "Suono regolare",
      title: "Un suono regolare",
    },
    strum: {
      bridge: {
        text: "Conta fino a quattro ed entra. Se ne perdi una, prendi la prossima.",
        title: "Ora la musica cammina",
      },
      canDo: "Dare una pennata su ogni battito",
      newThing: {
        text: "Ogni pennata cade su un battito, come un passo.",
        title: "Uno, due, tre, quattro",
      },
      result: "Un ritmo regolare fa battere il piede.",
      skill: "Pennate a tempo",
      title: "Tieni il ritmo",
    },
    "strum-twice": {
      bridge: {
        text: "Lascia oscillare la mano, anche tra una pennata e l’altra.",
        title: "Polso sciolto",
      },
      canDo: "Dare pennate in giù e in su a tempo",
      newThing: { text: "In giù sul battito, in su nel mezzo.", title: "Due per battito" },
      result: "Questa oscillazione è il suono di tante canzoni.",
      skill: "Pennate in giù e in su",
      title: "Giù e su",
    },
    "third-chord": {
      bridge: { text: "Prova a muovere tutte le dita insieme.", title: "Avanti e indietro" },
      canDo: "Passare a un terzo accordo e tornare",
      newThing: {
        text: "Metti un dito alla volta, poi suona tutto insieme.",
        title: "Un’altra forma",
      },
      result: "Tre accordi bastano per migliaia di canzoni.",
      skill: "Un terzo accordo",
      title: "Un terzo accordo",
    },
    "third-note": {
      bridge: {
        text: "L’ultima parte è l’inizio di una canzone che forse conosci.",
        title: "Ora diventano una melodia",
      },
      canDo: "Suonare tre note e l’inizio di una melodia",
      newThing: {
        text: "Prima trovala da sola. Poi si unisce alle altre due.",
        title: "Una terza nota",
      },
      result: "Queste tre note sono l’inizio di una vera melodia.",
      skill: "Tre note",
      title: "Tre note, una melodia",
    },
    twinkle: {
      bridge: {
        text: "Poi la melodia intera, dall’inizio alla fine.",
        title: "Prima la parte in mezzo",
      },
      canDo: "Suonare Brilla, brilla, stellina",
      newThing: { text: "Comincia e finisce allo stesso modo.", title: "Ascoltala una volta" },
      result: "Finisce come è cominciata, quindi c’è meno da imparare.",
      skill: "Brilla, brilla, stellina",
      title: "Brilla, brilla, stellina",
    },
    "twinkle-in-time": {
      bridge: { text: "La seconda volta va un po’ più veloce.", title: "Lenta, poi più veloce" },
      canDo: "Suonare la stessa melodia piano e poi più veloce",
      newThing: { text: "È la melodia che conosci. Ora va a tempo.", title: "Prima lenta" },
      result: "La velocità comincia dalla lentezza.",
      skill: "Prendere velocità",
      title: "Stellina, un po’ più veloce",
    },
    "two-per-beat": {
      bridge: { text: "Prova “uno e due e” mentre vai.", title: "Conta nella testa" },
      canDo: "Mettere due note in un battito",
      newThing: {
        text: "Il battito resta uguale. Due note se lo dividono.",
        title: "Il doppio più veloce",
      },
      result: "Era la tua prima melodia, due volte più veloce.",
      skill: "Due note per battito",
      title: "Due note per battito",
    },
    "wide-leaps": {
      bridge: { text: "L’ultima parte è l’inizio di Amazing Grace.", title: "Si sale" },
      canDo: "Andare dalla tua nota più grave a una acuta e tornare",
      newThing: {
        text: "La melodia sale a grandi passi, poi torna giù.",
        title: "Una lunga salita",
      },
      result: "Le grandi salite danno emozione a una melodia.",
      skill: "Salti ampi",
      title: "Dal grave all’acuto",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Tanti auguri a te",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "Mary aveva un agnellino",
    "ode-to-joy": "Inno alla gioia",
    twinkle: "Brilla, brilla, stellina",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
