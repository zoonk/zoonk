/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const es: LanguageWords = {
  chapters: {
    firstChords: { description: "Toca varias notas a la vez", title: "Primeros acordes" },
    firstSounds: {
      description: "Ponte a gusto y haz tus primeras notas",
      title: "Primeros sonidos",
    },
    firstTune: {
      description: "Notas largas y cortas, y una melodía de Beethoven",
      title: "Primeras melodías",
    },
    inTime: { description: "Mantén el ritmo, de lento a rápido", title: "A tiempo" },
    more: {
      description: "Los últimos sonidos que faltan para las grandes canciones",
      title: "Más sonidos",
    },
    twoThings: { description: "Movimientos nuevos que abren más canciones", title: "Un paso más" },
    wholePiece: {
      description: "De la primera nota a la última, para compartir",
      title: "Canciones enteras",
    },
  },
  course: "De tus primeras notas a canciones enteras, unos minutos cada vez",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
        },
        "first-sound": {
          body: {
            picture: "Una mano curvada sobre el extremo de un arco",
            text: "Sostén el arco como a un pajarito. Suelta los hombros.",
            title: "Sostenlo con suavidad",
          },
          newThing: {
            text: "La línea más gruesa es tu cuerda más gruesa. Un círculo vacío quiere decir que no pones ningún dedo.",
            title: "Una nota",
          },
        },
        "fourth-note": {
          body: {
            text: "Si suena un poco desafinado, mueve el dedo apenas.",
            title: "Confía en tu oído",
          },
        },
        leaps: {
          body: {
            text: "Para cambiar de cuerda, todo el brazo se inclina un poco. El arco sigue recto.",
            title: "Inclina el brazo",
          },
        },
        "long-and-short": {
          body: {
            text: "Muévelo lento en las notas largas, para que dure hasta el final.",
            title: "Ahorra arco",
          },
        },
        "second-note": {
          body: {
            text: "Pasa el arco lento y nivelado. Su propio peso hace el sonido.",
            title: "Una línea recta",
          },
          newThing: {
            text: "Los números son tus dedos, contados desde el índice.",
            title: "Una segunda nota",
          },
        },
        "third-note": {
          body: {
            text: "Que caigan como martillitos y luego se relajen.",
            title: "Deja caer los dedos",
          },
        },
        "two-per-beat": {
          body: {
            text: "Las notas rápidas piden solo un tramo corto, cerca del medio.",
            title: "Usa menos arco",
          },
        },
      },
      prompt: "Toca lo que ves.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
        },
        "fifth-note": {
          body: {
            text: "Los labios cansados son normales al principio. Haz una pausa corta cuando la necesites.",
            title: "Descansa los labios",
          },
        },
        "first-sound": {
          body: {
            picture: "Una persona sopla en la boquilla, vista de lado",
            text: "Cierra los labios y sopla hasta que vibren. Luego haz lo mismo en la boquilla.",
            title: "Primero, haz vibrar los labios",
          },
        },
        leaps: {
          body: {
            text: "Sopla más rápido para subir. Apretar más contra los labios no ayuda.",
            title: "Aire más rápido, nota más aguda",
          },
        },
        "long-and-short": {
          body: {
            text: "Sopla durante toda la nota, hasta su final.",
            title: "Que el aire no pare",
          },
        },
        "second-note": {
          body: {
            text: "Llena la barriga, con los hombros quietos. Mucho aire da un sonido lleno.",
            title: "Respira desde abajo",
          },
        },
        "third-note": {
          body: {
            text: "La misma posición de la mano puede dar varias notas. Labios más rápidos dan una más aguda.",
            title: "Tus labios eligen",
          },
        },
        "two-per-beat": {
          body: {
            text: "La lengua empieza cada nota mientras el aire sigue saliendo.",
            title: "Di “ta-ta”",
          },
        },
      },
      prompt: "Toca lo que ves.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
        },
        "first-chord": {
          body: {
            text: "Apóyalos en las puntas. Las yemas sensibles son normales al principio, el dolor no.",
            title: "Curva los dedos",
          },
          newThing: {
            text: "La línea más gruesa es tu cuerda más gruesa y un círculo vacío quiere decir ningún dedo. Los números son tus dedos, contados desde el índice.",
            title: "Varias notas a la vez",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Una persona sentada con el instrumento sobre una pierna, una mano en el mástil y la otra sobre las cuerdas",
            text: "Siéntate con la espalda recta y acércalo al cuerpo. Suelta los hombros.",
            title: "Apóyalo en la pierna",
          },
          newThing: {
            text: "La línea más gruesa es tu cuerda más gruesa y un círculo vacío quiere decir ningún dedo. Los números son tus dedos, contados desde el índice.",
            title: "Tres notas",
          },
        },
        "fourth-note": {
          body: {
            text: "Mantenlo relajado detrás del mástil. Una mano tensa se cansa pronto.",
            title: "Pulgar suelto",
          },
        },
        leaps: {
          body: {
            text: "La mano que toca se queda cerca. Bastan movimientos pequeños.",
            title: "Toca suave",
          },
        },
        steady: {
          body: {
            text: "Quédate cerca de la barrita de metal que está delante del dedo. Ahí hace falta menos fuerza.",
            title: "Presiona con la yema",
          },
        },
        strum: {
          body: {
            text: "Mantenlo suelto. Su propio peso hace casi todo el trabajo.",
            title: "Deja caer el brazo",
          },
        },
      },
      prompt: "Toca lo que ves.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
        },
        "first-chord": {
          body: {
            text: "Presiona las teclas en el mismo instante, como si fueran una sola.",
            title: "Todas a la vez",
          },
        },
        "first-notes": {
          body: {
            picture: "Una mano con los dedos curvos sobre las teclas",
            text: "Siéntate con la espalda recta y finge que sostienes una pelotita. Deja sueltas las muñecas.",
            title: "Curva los dedos",
          },
          newThing: {
            text: "Los números son tus dedos, contados desde el pulgar.",
            title: "Tres notas",
          },
        },
        "four-chords": {
          newThing: {
            text: "Con este tienes los acordes de cientos de canciones.",
            title: "El último de los cuatro",
          },
        },
        leaps: {
          body: {
            text: "Mantén los dedos cerca de las teclas, también al saltar.",
            title: "Quédate cerca",
          },
        },
        "sixth-note": {
          newThing: { text: "Abre un poco la mano para alcanzarla.", title: "Un paso más" },
        },
        steady: {
          body: {
            text: "Mantén la tecla abajo hasta la próxima nota. Si la sueltas, el sonido para.",
            title: "Presiona y quédate",
          },
        },
        strum: {
          canDo: "Tocar un acorde en cada tiempo",
          newThing: {
            text: "Cada acorde cae en un tiempo, como un paso.",
            title: "Uno, dos, tres, cuatro",
          },
          skill: "Acordes a tiempo",
          title: "Mantén el ritmo",
        },
        "strum-twice": {
          bridge: { text: "Quédate cerca de las teclas y rebota un poco.", title: "Muñeca suelta" },
          canDo: "Tocar un acorde dos veces en un tiempo",
          newThing: {
            text: "El tiempo sigue igual. El acorde suena dos veces.",
            title: "Dos por tiempo",
          },
          result: "Un rebote ligero hace avanzar la canción.",
          skill: "Acordes rápidos",
          title: "Dos acordes por tiempo",
        },
      },
      prompt: "Toca lo que ves.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Cantar Sublime gracia" },
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
          canDo: "Cantar varias melodías seguidas",
        },
        "fifth-note": {
          body: {
            text: "Deja la mandíbula suelta. Si se siente tensa, canta más suave.",
            title: "Agudo sin forzar",
          },
        },
        "first-notes": {
          body: {
            picture: "Una persona canta de pie, erguida, con una mano en la parte baja del vientre",
            text: "Llena la barriga, con los hombros quietos. Nunca hace falta forzar.",
            title: "Postura alta, aire abajo",
          },
          bridge: {
            text: "Tararea una nota cómoda y partimos de ahí.",
            title: "Empieza donde te sea fácil",
          },
          canDo: "Cantar tres notas y el comienzo de una melodía",
          newThing: {
            text: "Cada una es un poco más grave que la anterior. Primero escucha, luego cántala.",
            title: "Tres notas",
          },
        },
        "happy-birthday": { canDo: "Cantar Cumpleaños feliz" },
        "jingle-bells": { canDo: "Cantar el coro de Jingle Bells" },
        leaps: {
          body: {
            text: "Imagina la próxima nota y luego ve hacia ella.",
            title: "Óyela antes de cantarla",
          },
        },
        "long-and-short": {
          body: {
            text: "Toma aire en silencio donde la melodía descansa.",
            title: "Respira entre frases",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Cantar una melodía corta de principio a fin" },
        "next-notes": { canDo: "Cantar el comienzo de Cumpleaños feliz" },
        "ode-in-time": { canDo: "Cantar una melodía entera a tiempo" },
        "ode-to-joy": { canDo: "Cantar el Himno a la alegría" },
        saints: { canDo: "Cantar When the Saints Go Marching In" },
        steady: {
          body: { text: "Abre la boca y deja salir el aire hasta el final.", title: "Canta “ah”" },
        },
        twinkle: { canDo: "Cantar Estrellita, ¿dónde estás?" },
        "twinkle-in-time": { canDo: "Cantar la misma melodía lento y luego más rápido" },
        "two-per-beat": {
          body: {
            text: "Así las notas rápidas salen claras y fáciles.",
            title: "Canta “la-la-la”",
          },
        },
      },
      prompt: "Canta lo que ves.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Si algo se te va, sigue adelante. Casi nadie lo nota.",
            title: "Respira hondo",
          },
        },
        "fifth-note": {
          body: {
            text: "Los labios cansados son normales al principio. Haz una pausa corta cuando la necesites.",
            title: "Descansa los labios",
          },
        },
        "first-sound": {
          body: {
            picture: "Una persona toca con el instrumento en los labios y las dos manos en él",
            text: "Respira desde abajo y sopla con calma. Suave y parejo es mejor que fuerte.",
            title: "Un soplo suave y parejo",
          },
        },
        leaps: {
          body: {
            text: "Algunos saltos mueven muchos dedos. Que todos vayan en el mismo instante.",
            title: "Muévelos juntos",
          },
        },
        "long-and-short": {
          body: {
            text: "Sopla durante toda la nota, hasta su final.",
            title: "Que el aire no pare",
          },
        },
        "second-note": {
          body: {
            text: "Usa la parte blanda de los dedos. El hueco más pequeño cambia el sonido.",
            title: "Sin huecos",
          },
        },
        "third-note": {
          body: {
            text: "Que floten justo encima de su lugar. Los movimientos grandes te frenan.",
            title: "Dedos cerca",
          },
        },
        "two-per-beat": {
          body: {
            text: "La lengua empieza cada nota mientras el aire sigue saliendo.",
            title: "Di “ta-ta”",
          },
        },
      },
      prompt: "Toca lo que ves.",
    },
  },
  instruments: {
    accordion: { aliases: ["acordeón de teclas", "acordeón de piano"], name: "Acordeón" },
    altoSax: { aliases: ["sax alto", "sax", "saxofón", "saxo"], name: "Saxofón alto" },
    bassGuitar: { aliases: ["bajo eléctrico", "guitarra baja"], name: "Bajo" },
    bassoon: { aliases: [], name: "Fagot" },
    cello: { aliases: ["chelo", "cello", "violoncello"], name: "Violonchelo" },
    clarinet: { aliases: [], name: "Clarinete" },
    doubleBass: { aliases: [], name: "Contrabajo" },
    flute: {
      aliases: ["flauta travesera", "flauta transversal", "flauta"],
      name: "Flauta traversa",
    },
    frenchHorn: { aliases: ["corno", "trompa"], name: "Corno francés" },
    guitar: {
      aliases: ["guitarra acústica", "guitarra eléctrica", "guitarra clásica", "guitarra española"],
      name: "Guitarra",
    },
    mandolin: { aliases: [], name: "Mandolina" },
    oboe: { aliases: [], name: "Oboe" },
    piano: { aliases: ["teclado", "piano digital", "piano eléctrico"], name: "Piano" },
    piccolo: { aliases: ["piccolo", "píccolo"], name: "Flautín" },
    sopranoSax: { aliases: ["sax soprano", "saxo soprano"], name: "Saxofón soprano" },
    tenorSax: { aliases: ["sax tenor", "saxo tenor"], name: "Saxofón tenor" },
    trombone: { aliases: ["trombón de vara"], name: "Trombón" },
    trumpet: { aliases: [], name: "Trompeta" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["ukelele", "uke"], name: "Ukulele" },
    viola: { aliases: [], name: "Viola" },
    violin: { aliases: [], name: "Violín" },
    voice: { aliases: ["cantar", "voz"], name: "Canto" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Esta melodía suena mejor cuando nadie corre.", title: "Lento y suave" },
      canDo: "Tocar Sublime gracia",
      newThing: {
        text: "Esta se mece de tres en tres: uno, dos, tres.",
        title: "Escucha la primera mitad",
      },
      result: "En las melodías lentas es donde crece tu sonido.",
      skill: "Sublime gracia",
      title: "Sublime gracia",
    },
    "bass-line": {
      bridge: { text: "Los demás siguen tus notas firmes.", title: "Tú sostienes todo" },
      canDo: "Tocar la parte grave de una canción",
      newThing: { text: "Estas notas sostienen la canción desde abajo.", title: "La parte grave" },
      result: "Esta parte es la que mantiene unida a una banda.",
      skill: "La línea de bajo",
      title: "La línea de bajo",
    },
    "change-in-time": {
      bridge: {
        text: "Sigue contando mientras tus dedos se mueven.",
        title: "Usa el tiempo vacío",
      },
      canDo: "Cambiar de acorde sin perder el ritmo",
      newThing: {
        text: "El tiempo vacío está ahí para tu cambio.",
        title: "Un tiempo para moverte",
      },
      result: "Mantener el ritmo vale más que un acorde perfecto.",
      skill: "Cambio a tiempo",
      title: "Cambia a tiempo",
    },
    "chord-song": {
      bridge: {
        text: "Escucha la melodía en tu cabeza mientras tocas los acordes.",
        title: "La melodía y luego los acordes",
      },
      canDo: "Tocar los acordes de una canción",
      newThing: {
        text: "Dos acordes sostienen la melodía que ya conoces.",
        title: "La otra mitad de la canción",
      },
      result: "Con estos acordes, alguien ya puede cantar.",
      skill: "Acordes de una canción",
      title: "Acordes para una melodía",
    },
    concert: {
      bridge: {
        text: "Invita a alguien a escuchar, si quieres.",
        title: "Cuatro melodías seguidas",
      },
      canDo: "Tocar varias melodías seguidas",
      result: "Cuatro melodías seguidas ya son un concierto.",
      skill: "Un pequeño concierto",
      title: "Tu primer concierto",
    },
    "fifth-note": {
      bridge: { text: "Sube, da la vuelta y baja.", title: "Las cinco seguidas" },
      canDo: "Subir cinco notas y volver",
      newThing: {
        text: "Es la última que falta para una melodía famosa.",
        title: "Una quinta nota",
      },
      result: "Cinco notas alcanzan para cientos de melodías.",
      skill: "Cinco notas",
      title: "Cinco notas",
    },
    "first-chord": {
      bridge: {
        text: "La música espera mientras tus dedos encuentran su lugar.",
        title: "Tómate el tiempo que necesites",
      },
      canDo: "Tocar tu primer acorde",
      newThing: {
        text: "Juntas forman un acorde. Pon un dedo a la vez.",
        title: "Varias notas a la vez",
      },
      result: "Los dedos encuentran el acorde más rápido cada día.",
      skill: "Primer acorde",
      title: "Tu primer acorde",
    },
    "first-notes": {
      bridge: {
        text: "Tómate tu tiempo. Zoonk te espera.",
        title: "Deja la pantalla donde puedas verla",
      },
      canDo: "Tocar tres notas y el comienzo de una melodía",
      newThing: {
        text: "Cada una tiene su lugar. Primero escucha, luego encuéntrala.",
        title: "Tres notas",
      },
      result: "Esas tres notas son el comienzo de una melodía de verdad.",
      skill: "Primeras notas",
      title: "Tus primeras notas",
    },
    "first-sound": {
      bridge: {
        text: "Tómate tu tiempo. Zoonk te espera.",
        title: "Deja la pantalla donde puedas verla",
      },
      canDo: "Hacer un sonido largo y parejo",
      newThing: { text: "Escúchala una vez. Ese es el sonido que buscas.", title: "Una nota" },
      result: "Todos los que tocan empezaron con un sonido largo.",
      skill: "Primer sonido",
      title: "Tu primer sonido",
    },
    "four-chords": {
      bridge: {
        text: "Después del último acorde, empieza otra vez por el primero.",
        title: "Una y otra vuelta",
      },
      canDo: "Dar la vuelta a cuatro acordes y volver a empezar",
      newThing: {
        text: "Cientos de canciones giran alrededor de estos cuatro acordes.",
        title: "Los cuatro famosos",
      },
      result: "Vas a empezar a oír estos cuatro acordes en todas partes.",
      skill: "Cuatro acordes en rueda",
      title: "Cuatro acordes, cientos de canciones",
    },
    "fourth-chord": {
      bridge: { text: "Ve tan lento como quieras.", title: "Tres acordes seguidos" },
      canDo: "Pasar por tres acordes seguidos",
      newThing: { text: "Tómate tu tiempo. Un dedo después del otro.", title: "Una forma más" },
      result: "Cada vez que vuelves, la forma sale más rápido.",
      skill: "Un cuarto acorde",
      title: "Un cuarto acorde",
    },
    "fourth-note": {
      bridge: {
        text: "La nota nueva va sola primero y luego junto a una conocida.",
        title: "Subir y volver",
      },
      canDo: "Subir cuatro notas y volver",
      newThing: { text: "Va justo después de las tres que conoces.", title: "Una cuarta nota" },
      result: "Casi todas las melodías se mueven así, paso a paso.",
      skill: "Una cuarta nota",
      title: "Una nota más",
    },
    "happy-birthday": {
      bridge: {
        text: "Apréndela por partes y luego mantén el ritmo.",
        title: "Para la próxima fiesta",
      },
      canDo: "Tocar Cumpleaños feliz",
      newThing: {
        text: "Esta te la sabes de memoria. El salto grande viene después.",
        title: "Escucha la primera mitad",
      },
      result: "Siempre hay un cumpleaños cerca.",
      skill: "Cumpleaños feliz",
      title: "Cumpleaños feliz",
    },
    "hold-and-rest": {
      bridge: {
        text: "Un tiempo en silencio dura lo mismo que cualquier otro.",
        title: "Cuenta los huecos",
      },
      canDo: "Sostener notas largas y callar en los silencios",
      newThing: {
        text: "Un silencio es un tiempo sin sonido. Sigue contando.",
        title: "El silencio también cuenta",
      },
      result: "El silencio también es parte de la música.",
      skill: "Notas largas y silencios",
      title: "Sostén y descansa",
    },
    "jingle-bells": {
      bridge: {
        text: "La primera mitad vuelve con un final nuevo.",
        title: "La mitad y luego todo",
      },
      canDo: "Tocar el coro de Jingle Bells",
      newThing: {
        text: "La vas a reconocer enseguida. Solo necesita cinco notas.",
        title: "Escucha la primera mitad",
      },
      result: "Las mismas notas vuelven una y otra vez. Por eso se pega.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Hoy no hay nada nuevo que buscar. Solo cambia el orden.",
        title: "Las mismas notas, otro orden",
      },
      canDo: "Saltar una nota y llegar a la correcta",
      newThing: {
        text: "Ve de la primera nota a la última. Mira antes de moverte.",
        title: "Por encima de la del medio",
      },
      result: "Las melodías saltan así todo el tiempo.",
      skill: "Saltar una nota",
      title: "Sáltate una nota",
    },
    leaps: {
      bridge: { text: "Ten la vista en la próxima nota, no en esta.", title: "Mira adelante" },
      canDo: "Saltar de una nota grave a una aguda",
      newThing: {
        text: "Estas notas no son vecinas. Mira la siguiente antes de dejar esta.",
        title: "A saltos",
      },
      result: "Mirar adelante hace que los saltos parezcan más chicos.",
      skill: "Saltos más grandes",
      title: "Saltos más grandes",
    },
    "left-hand": {
      bridge: {
        text: "Puede sentirse torpe. Es normal.",
        title: "La mano derecha puede descansar",
      },
      canDo: "Tocar una melodía con la mano izquierda",
      newThing: {
        text: "Es la misma melodía, con la otra mano. Empieza con el dedo medio.",
        title: "La otra mano",
      },
      result: "Cada mano aprende a su propio paso.",
      skill: "Mano izquierda",
      title: "Tu mano izquierda",
    },
    "long-and-short": {
      bridge: {
        text: "Las cortas pasan pronto. Las largas se toman su tiempo.",
        title: "Deja durar las largas",
      },
      canDo: "Dar su tiempo a las notas largas y a las cortas",
      newThing: {
        text: "Es una canción francesa antigua. Algunas notas duran el doble que otras.",
        title: "Escúchala una vez",
      },
      result: "Las notas largas dejan respirar a la melodía.",
      skill: "Notas largas y cortas",
      title: "Notas largas y cortas",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "El final va primero, solo.", title: "De principio a fin" },
      canDo: "Tocar una melodía corta de principio a fin",
      newThing: {
        text: "Quizá ya la has cantado alguna vez. Ya conoces todas sus notas.",
        title: "Escúchala una vez",
      },
      result: "Una melodía entera, de la primera nota a la última.",
      skill: "Primera melodía",
      title: "Tu primera melodía",
    },
    "more-notes": {
      bridge: {
        text: "Va sola primero y luego entre notas conocidas.",
        title: "La nueva con las de siempre",
      },
      canDo: "Sumar una nota nueva a las que conoces",
      newThing: { text: "Está junto a una que ya conoces.", title: "Una nota nueva" },
      result: "Cada nota nueva abre la puerta a más melodías.",
      skill: "Una nota nueva",
      title: "Una nota nueva",
    },
    "next-notes": {
      bridge: {
        text: "La última parte es el comienzo de Cumpleaños feliz.",
        title: "Una canción que todos conocen",
      },
      canDo: "Tocar el comienzo de Cumpleaños feliz",
      newThing: {
        text: "Después de esto tienes todas las notas de las próximas melodías.",
        title: "Ya casi",
      },
      result: "Todas las notas de las próximas melodías ya están ahí.",
      skill: "Primera frase de Cumpleaños feliz",
      title: "El comienzo de Cumpleaños feliz",
    },
    "ode-in-time": {
      bridge: { text: "Si se te va una nota, entra en la siguiente.", title: "Sigue adelante" },
      canDo: "Tocar una melodía entera a tiempo",
      newThing: {
        text: "La primera nota se queda un poco más. La siguiente es rápida.",
        title: "Una larga, una corta",
      },
      result: "Seguir adelante es lo que la convierte en música.",
      skill: "Una melodía a tiempo",
      title: "Himno a la alegría, a tiempo",
    },
    "ode-to-joy": {
      bridge: {
        text: "Las dos mitades son casi iguales. Solo cambia el final.",
        title: "Mitad, mitad y luego todo",
      },
      canDo: "Tocar el Himno a la alegría",
      newThing: {
        text: "La melodía de Beethoven usa solo las cinco notas que conoces.",
        title: "Escucha la primera mitad",
      },
      result: "Esta melodía emociona a la gente desde hace doscientos años.",
      skill: "Himno a la alegría",
      title: "Himno a la alegría",
    },
    "on-the-beat": {
      bridge: {
        text: "Cuenta hasta cuatro y entra. Si se te va una, toma la siguiente.",
        title: "Ahora la música avanza",
      },
      canDo: "Seguir un ritmo firme",
      newThing: {
        text: "Cada nota cae en un tiempo, como un paso.",
        title: "Uno, dos, tres, cuatro",
      },
      result: "Un ritmo firme hace mover el pie a cualquiera.",
      skill: "Mantener el ritmo",
      title: "Mantén el ritmo",
    },
    saints: {
      bridge: {
        text: "Apréndela lento y luego mantén el ritmo.",
        title: "Una canción para marchar",
      },
      canDo: "Tocar When the Saints Go Marching In",
      newThing: {
        text: "Las mismas pocas notas empiezan una frase tras otra.",
        title: "Escucha la primera mitad",
      },
      result: "Las bandas callejeras marchan con ella desde hace cien años.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "Un cambio tranquilo vale más que uno rápido.",
        title: "Un acorde y luego el otro",
      },
      canDo: "Cambiar entre dos acordes",
      newThing: { text: "Mira dónde va cada dedo antes de moverte.", title: "Una forma nueva" },
      result: "Los cambios lentos de hoy serán rápidos mañana.",
      skill: "Cambio de acordes",
      title: "Un segundo acorde",
    },
    "second-note": {
      bridge: {
        text: "Tómate tu tiempo entre las dos. No hay prisa.",
        title: "Una y luego la otra",
      },
      canDo: "Pasar de una nota a otra",
      newThing: { text: "Mira qué cambia y qué se queda quieto.", title: "Una segunda nota" },
      result: "Toda melodía está hecha de pasos como este.",
      skill: "Dos notas",
      title: "Dos notas",
    },
    "sixth-note": {
      bridge: {
        text: "La última parte es el comienzo de Estrellita, ¿dónde estás?",
        title: "Abre otra melodía",
      },
      canDo: "Llegar a una sexta nota y volver",
      newThing: { text: "Va justo después de las cinco que conoces.", title: "Un paso más" },
      result: "En seis notas caben algunas de las melodías más conocidas.",
      skill: "Una sexta nota",
      title: "Una sexta nota",
    },
    steady: {
      bridge: {
        text: "Dale a cada nota el mismo tiempo y la misma fuerza.",
        title: "Hoy conviene ir lento",
      },
      canDo: "Mantener el mismo sonido de una nota a otra",
      newThing: {
        text: "Deja que cada nota dure. La siguiente empieza cuando termina.",
        title: "Largo y parejo",
      },
      result: "Las notas parejas suenan bien a cualquier velocidad.",
      skill: "Sonido parejo",
      title: "Un sonido parejo",
    },
    strum: {
      bridge: {
        text: "Cuenta hasta cuatro y entra. Si se te va uno, toma el siguiente.",
        title: "Ahora la música avanza",
      },
      canDo: "Rasguear una vez en cada tiempo",
      newThing: {
        text: "Cada rasgueo cae en un tiempo, como un paso.",
        title: "Uno, dos, tres, cuatro",
      },
      result: "Un ritmo firme hace mover el pie a cualquiera.",
      skill: "Rasgueo a tiempo",
      title: "Mantén el ritmo",
    },
    "strum-twice": {
      bridge: {
        text: "Deja que tu mano siga balanceándose, también entre rasgueos.",
        title: "Muñeca suelta",
      },
      canDo: "Rasguear abajo y arriba a tiempo",
      newThing: { text: "Abajo en el tiempo, arriba en medio.", title: "Dos por tiempo" },
      result: "Ese vaivén es el sonido de muchas canciones.",
      skill: "Rasgueo abajo y arriba",
      title: "Abajo y arriba",
    },
    "third-chord": {
      bridge: { text: "Intenta mover todos los dedos al mismo tiempo.", title: "Ida y vuelta" },
      canDo: "Cambiar a un tercer acorde y volver",
      newThing: { text: "Pon un dedo a la vez y luego toca todo junto.", title: "Otra forma" },
      result: "Tres acordes alcanzan para miles de canciones.",
      skill: "Un tercer acorde",
      title: "Un tercer acorde",
    },
    "third-note": {
      bridge: {
        text: "La última parte es el comienzo de una canción que quizá conoces.",
        title: "Ahora forman una melodía",
      },
      canDo: "Tocar tres notas y el comienzo de una melodía",
      newThing: {
        text: "Primero encuéntrala sola. Luego se une a las otras dos.",
        title: "Una tercera nota",
      },
      result: "Esas tres notas son el comienzo de una melodía de verdad.",
      skill: "Tres notas",
      title: "Tres notas, una melodía",
    },
    twinkle: {
      bridge: { text: "Luego la melodía entera, de principio a fin.", title: "Primero el medio" },
      canDo: "Tocar Estrellita, ¿dónde estás?",
      newThing: { text: "Empieza y termina de la misma manera.", title: "Escúchala una vez" },
      result: "Termina como empezó, así que hay menos que aprender.",
      skill: "Estrellita, ¿dónde estás?",
      title: "Estrellita, ¿dónde estás?",
    },
    "twinkle-in-time": {
      bridge: { text: "La segunda vez va un poco más rápido.", title: "Lento y luego más rápido" },
      canDo: "Tocar la misma melodía lento y luego más rápido",
      newThing: {
        text: "Es la melodía que conoces. Ahora avanza con el ritmo.",
        title: "Primero lento",
      },
      result: "En lo lento empieza lo rápido.",
      skill: "Ganar velocidad",
      title: "Estrellita, un poco más rápido",
    },
    "two-per-beat": {
      bridge: { text: "Prueba con “uno y dos y” mientras avanzas.", title: "Cuenta en tu cabeza" },
      canDo: "Poner dos notas en un tiempo",
      newThing: {
        text: "El tiempo sigue igual. Dos notas lo comparten.",
        title: "El doble de rápido",
      },
      result: "Esa fue tu primera melodía, el doble de rápido.",
      skill: "Dos notas por tiempo",
      title: "Dos notas por tiempo",
    },
    "wide-leaps": {
      bridge: { text: "La última parte es el comienzo de Sublime gracia.", title: "A subir" },
      canDo: "Ir de tu nota más grave a una aguda y volver",
      newThing: {
        text: "La melodía sube a pasos grandes y luego baja.",
        title: "Una larga subida",
      },
      result: "Las grandes subidas le dan emoción a una melodía.",
      skill: "Saltos amplios",
      title: "De lo grave a lo agudo",
    },
  },
  tunes: {
    "amazing-grace": "Sublime gracia",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Cumpleaños feliz",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "María tenía un corderito",
    "ode-to-joy": "Himno a la alegría",
    twinkle: "Estrellita, ¿dónde estás?",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
