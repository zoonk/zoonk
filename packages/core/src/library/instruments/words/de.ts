/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const de: LanguageWords = {
  chapters: {
    firstChords: { description: "Mehrere Töne auf einmal spielen", title: "Erste Akkorde" },
    firstSounds: {
      description: "Mach es dir bequem und spiel deine ersten Töne",
      title: "Erste Töne",
    },
    firstTune: {
      description: "Lange und kurze Töne und eine Melodie von Beethoven",
      title: "Erste Melodien",
    },
    inTime: { description: "Den Takt halten, von langsam bis schnell", title: "Im Takt" },
    more: { description: "Die letzten Töne, die für die großen Lieder fehlen", title: "Mehr Töne" },
    twoThings: { description: "Neue Bewegungen, die mehr Lieder öffnen", title: "Weiter greifen" },
    wholePiece: {
      description: "Vom ersten bis zum letzten Ton, bereit zum Vorspielen",
      title: "Ganze Lieder",
    },
  },
  course: "Von deinen ersten Tönen bis zu ganzen Stücken, immer nur ein paar Minuten",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
        },
        "first-sound": {
          body: {
            picture: "Eine Hand liegt rund über dem Ende eines Bogens",
            text: "Halt den Bogen wie einen kleinen Vogel. Lass die Schultern sinken.",
            title: "Halt ihn ganz leicht",
          },
          newThing: {
            text: "Die dickste Linie ist deine dickste Saite. Ein offener Ring heißt: kein Finger.",
            title: "Ein Ton",
          },
        },
        "fourth-note": {
          body: {
            text: "Klingt es etwas schief, beweg den Finger ein winziges Stück.",
            title: "Vertrau deinem Ohr",
          },
        },
        leaps: {
          body: {
            text: "Zum Saitenwechsel neigt sich der ganze Arm ein wenig. Der Bogen bleibt gerade.",
            title: "Neig den Arm",
          },
        },
        "long-and-short": {
          body: {
            text: "Zieh ihn bei langen Tönen langsam, damit er bis zum Ende reicht.",
            title: "Spar Bogen",
          },
        },
        "second-note": {
          body: {
            text: "Zieh den Bogen langsam und waagerecht. Sein Gewicht macht den Klang.",
            title: "Eine gerade Linie",
          },
          newThing: {
            text: "Die Zahlen sind deine Finger, ab dem Zeigefinger gezählt.",
            title: "Ein zweiter Ton",
          },
        },
        "third-note": {
          body: {
            text: "Sie landen wie kleine Hämmer und entspannen sich dann.",
            title: "Lass die Finger fallen",
          },
        },
        "two-per-beat": {
          body: {
            text: "Schnelle Töne brauchen nur ein kurzes Stück, nahe der Mitte.",
            title: "Weniger Bogen",
          },
        },
      },
      prompt: "Spiel, was du siehst.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
        },
        "fifth-note": {
          body: {
            text: "Müde Lippen sind am Anfang normal. Mach eine kurze Pause, wenn du sie brauchst.",
            title: "Lass die Lippen ruhen",
          },
        },
        "first-sound": {
          body: {
            picture: "Jemand bläst in das Mundstück, von der Seite gesehen",
            text: "Schließ die Lippen und blas, bis sie vibrieren. Dann mach dasselbe ins Mundstück.",
            title: "Erst summen die Lippen",
          },
        },
        leaps: {
          body: {
            text: "Blas schneller, um hochzukommen. Fester gegen die Lippen drücken hilft nicht.",
            title: "Schnellere Luft, höherer Ton",
          },
        },
        "long-and-short": {
          body: {
            text: "Blas den ganzen Ton durch, bis zu seinem Ende.",
            title: "Lass die Luft fließen",
          },
        },
        "second-note": {
          body: {
            text: "Lass den Bauch voll werden, die Schultern bleiben ruhig. Viel Luft gibt einen vollen Klang.",
            title: "Atme tief ein",
          },
        },
        "third-note": {
          body: {
            text: "Dieselbe Handhaltung kann mehrere Töne geben. Schnellere Lippen geben einen höheren.",
            title: "Deine Lippen entscheiden",
          },
        },
        "two-per-beat": {
          body: {
            text: "Die Zunge beginnt jeden Ton, während die Luft weiterfließt.",
            title: "Sag „ta-ta“",
          },
        },
      },
      prompt: "Spiel, was du siehst.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
        },
        "first-chord": {
          body: {
            text: "Stell sie auf die Spitzen. Empfindliche Kuppen sind am Anfang normal, Schmerzen nicht.",
            title: "Mach die Finger rund",
          },
          newThing: {
            text: "Die dickste Linie ist deine dickste Saite, ein offener Ring heißt: kein Finger. Die Zahlen sind deine Finger, ab dem Zeigefinger gezählt.",
            title: "Mehrere Töne zugleich",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Jemand sitzt mit dem Instrument auf einem Bein, eine Hand am Hals und die andere über den Saiten",
            text: "Sitz aufrecht und lehn das Instrument sanft an dich. Lass die Schultern sinken.",
            title: "Leg es auf dein Bein",
          },
          newThing: {
            text: "Die dickste Linie ist deine dickste Saite, ein offener Ring heißt: kein Finger. Die Zahlen sind deine Finger, ab dem Zeigefinger gezählt.",
            title: "Drei Töne",
          },
        },
        "fourth-note": {
          body: {
            text: "Lass ihn hinter dem Hals entspannt. Eine verkrampfte Hand wird schnell müde.",
            title: "Lockerer Daumen",
          },
        },
        leaps: {
          body: {
            text: "Die Hand, die zupft, bleibt nah dran. Kleine Bewegungen reichen.",
            title: "Zupf sanft",
          },
        },
        steady: {
          body: {
            text: "Bleib nah am Metallstäbchen vor deinem Finger. Dort brauchst du weniger Kraft.",
            title: "Drück mit den Fingerspitzen",
          },
        },
        strum: {
          body: {
            text: "Halt ihn locker. Sein Gewicht macht fast die ganze Arbeit.",
            title: "Lass den Arm fallen",
          },
        },
      },
      prompt: "Spiel, was du siehst.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
        },
        "first-chord": {
          body: {
            text: "Drück die Tasten im selben Moment, als wären sie eine.",
            title: "Alle auf einmal",
          },
        },
        "first-notes": {
          body: {
            picture: "Eine Hand mit runden Fingern auf den Tasten",
            text: "Sitz aufrecht, als hättest du einen kleinen Ball in der Hand. Halt die Handgelenke locker.",
            title: "Mach die Finger rund",
          },
          newThing: {
            text: "Die Zahlen sind deine Finger, ab dem Daumen gezählt.",
            title: "Drei Töne",
          },
        },
        "four-chords": {
          newThing: {
            text: "Mit ihm hast du die Akkorde für Hunderte Lieder.",
            title: "Der letzte der vier",
          },
        },
        leaps: {
          body: {
            text: "Lass die Finger nah an den Tasten, auch beim Springen.",
            title: "Bleib nah dran",
          },
        },
        "sixth-note": {
          newThing: {
            text: "Öffne die Hand ein wenig, um ihn zu erreichen.",
            title: "Ein Schritt weiter",
          },
        },
        steady: {
          body: {
            text: "Halt die Taste bis zum nächsten Ton. Lässt du los, hört der Klang auf.",
            title: "Drücken und bleiben",
          },
        },
        strum: {
          canDo: "Auf jeden Schlag einen Akkord spielen",
          newThing: {
            text: "Jeder Akkord fällt auf einen Schlag, wie ein Schritt.",
            title: "Eins, zwei, drei, vier",
          },
          skill: "Akkorde im Takt",
          title: "Halte den Takt",
        },
        "strum-twice": {
          bridge: {
            text: "Bleib nah an den Tasten und feder leicht.",
            title: "Lockeres Handgelenk",
          },
          canDo: "Einen Akkord zweimal pro Schlag spielen",
          newThing: {
            text: "Der Schlag bleibt gleich. Der Akkord klingt zweimal.",
            title: "Zwei pro Schlag",
          },
          result: "Leichtes Federn bringt ein Lied in Bewegung.",
          skill: "Schnelle Akkorde",
          title: "Zwei Akkorde pro Schlag",
        },
      },
      prompt: "Spiel, was du siehst.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Amazing Grace singen" },
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
          canDo: "Mehrere Melodien hintereinander singen",
        },
        "fifth-note": {
          body: {
            text: "Lass den Kiefer locker. Wird es eng, sing leiser.",
            title: "Hoch ohne Druck",
          },
        },
        "first-notes": {
          body: {
            picture: "Jemand steht aufrecht und singt, eine Hand unten am Bauch",
            text: "Lass den Bauch voll werden, die Schultern bleiben ruhig. Du musst nie drücken.",
            title: "Steh aufrecht, atme tief",
          },
          bridge: {
            text: "Summ einen bequemen Ton und wir beginnen dort.",
            title: "Fang da an, wo es leicht ist",
          },
          canDo: "Drei Töne und den Anfang einer Melodie singen",
          newThing: {
            text: "Jeder liegt etwas tiefer als der davor. Hör erst zu und sing ihn dann nach.",
            title: "Drei Töne",
          },
        },
        "happy-birthday": { canDo: "Zum Geburtstag viel Glück singen" },
        "jingle-bells": { canDo: "Den Refrain von Jingle Bells singen" },
        leaps: {
          body: {
            text: "Stell dir den nächsten Ton vor und geh dann hin.",
            title: "Hör ihn, bevor du singst",
          },
        },
        "long-and-short": {
          body: {
            text: "Hol leise Luft, wo die Melodie pausiert.",
            title: "Atme zwischen den Zeilen",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Eine kurze Melodie von Anfang bis Ende singen" },
        "next-notes": { canDo: "Den Anfang von Zum Geburtstag viel Glück singen" },
        "ode-in-time": { canDo: "Eine ganze Melodie im Takt singen" },
        "ode-to-joy": { canDo: "Die Ode an die Freude singen" },
        saints: { canDo: "Oh When the Saints singen" },
        steady: {
          body: {
            text: "Öffne den Mund und lass die Luft bis zum Ende fließen.",
            title: "Sing „ah“",
          },
        },
        twinkle: { canDo: "Funkel, funkel, kleiner Stern singen" },
        "twinkle-in-time": { canDo: "Dasselbe Lied langsam und dann schneller singen" },
        "two-per-beat": {
          body: { text: "So bleiben schnelle Töne klar und leicht.", title: "Sing „la-la-la“" },
        },
      },
      prompt: "Sing, was du siehst.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Wenn etwas schiefgeht, mach weiter. Die meisten merken es gar nicht.",
            title: "Atme einmal durch",
          },
        },
        "fifth-note": {
          body: {
            text: "Müde Lippen sind am Anfang normal. Mach eine kurze Pause, wenn du sie brauchst.",
            title: "Lass die Lippen ruhen",
          },
        },
        "first-sound": {
          body: {
            picture: "Jemand spielt mit dem Instrument an den Lippen und beiden Händen daran",
            text: "Atme tief ein und blas sachte. Weich und gleichmäßig ist besser als laut.",
            title: "Ein sanfter, ruhiger Luftstrom",
          },
        },
        leaps: {
          body: {
            text: "Manche Sprünge bewegen viele Finger. Beweg sie alle im selben Moment.",
            title: "Alle zusammen",
          },
        },
        "long-and-short": {
          body: {
            text: "Blas den ganzen Ton durch, bis zu seinem Ende.",
            title: "Lass die Luft fließen",
          },
        },
        "second-note": {
          body: {
            text: "Nimm die weichen Fingerkuppen. Schon die kleinste Lücke ändert den Klang.",
            title: "Keine Lücken",
          },
        },
        "third-note": {
          body: {
            text: "Lass sie knapp über ihrem Platz schweben. Große Bewegungen bremsen dich.",
            title: "Finger nah dran",
          },
        },
        "two-per-beat": {
          body: {
            text: "Die Zunge beginnt jeden Ton, während die Luft weiterfließt.",
            title: "Sag „ta-ta“",
          },
        },
      },
      prompt: "Spiel, was du siehst.",
    },
  },
  instruments: {
    accordion: { aliases: ["Pianoakkordeon", "Klavierakkordeon"], name: "Akkordeon" },
    altoSax: {
      aliases: ["Altsaxophon", "Alt-Sax", "Saxofon", "Saxophon", "Sax"],
      name: "Altsaxofon",
    },
    bassGuitar: { aliases: ["Bass", "Bassgitarre", "Elektrobass"], name: "E-Bass" },
    bassoon: { aliases: [], name: "Fagott" },
    cello: { aliases: ["Violoncello"], name: "Cello" },
    clarinet: { aliases: [], name: "Klarinette" },
    doubleBass: { aliases: [], name: "Kontrabass" },
    flute: { aliases: ["Flöte"], name: "Querflöte" },
    frenchHorn: { aliases: ["Horn", "French Horn"], name: "Waldhorn" },
    guitar: {
      aliases: ["Akustikgitarre", "E-Gitarre", "Konzertgitarre", "Westerngitarre"],
      name: "Gitarre",
    },
    mandolin: { aliases: [], name: "Mandoline" },
    oboe: { aliases: [], name: "Oboe" },
    piano: { aliases: ["Piano", "Keyboard", "E-Piano", "Digitalpiano"], name: "Klavier" },
    piccolo: { aliases: ["Piccolo", "Pikkoloflöte"], name: "Piccoloflöte" },
    sopranoSax: { aliases: ["Sopransaxophon", "Sopran-Sax"], name: "Sopransaxofon" },
    tenorSax: { aliases: ["Tenorsaxophon", "Tenor-Sax"], name: "Tenorsaxofon" },
    trombone: { aliases: ["Zugposaune"], name: "Posaune" },
    trumpet: { aliases: [], name: "Trompete" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["Uke"], name: "Ukulele" },
    viola: { aliases: ["Viola"], name: "Bratsche" },
    violin: { aliases: ["Violine", "Fiedel"], name: "Geige" },
    voice: { aliases: ["Singen", "Stimme"], name: "Gesang" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Dieses Lied klingt am schönsten ohne Eile.", title: "Langsam und sanft" },
      canDo: "Amazing Grace spielen",
      newThing: {
        text: "Dieses Lied wiegt sich im Dreier: eins, zwei, drei.",
        title: "Hör die erste Hälfte",
      },
      result: "An langsamen Liedern wächst dein Klang.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: {
        text: "Die anderen folgen deinen ruhigen Tönen.",
        title: "Du hältst alles zusammen",
      },
      canDo: "Die tiefe Stimme eines Liedes spielen",
      newThing: { text: "Diese Töne tragen das Lied von unten.", title: "Die tiefe Stimme" },
      result: "Diese Stimme hält eine Band zusammen.",
      skill: "Die Basslinie",
      title: "Die Basslinie",
    },
    "change-in-time": {
      bridge: {
        text: "Zähl weiter, während sich deine Finger bewegen.",
        title: "Nutz den leeren Schlag",
      },
      canDo: "Akkorde wechseln, ohne den Takt zu verlieren",
      newThing: {
        text: "Der leere Schlag ist für deinen Wechsel da.",
        title: "Ein Schlag zum Wechseln",
      },
      result: "Im Takt bleiben ist mehr wert als ein perfekter Akkord.",
      skill: "Im Takt wechseln",
      title: "Wechsel im Takt",
    },
    "chord-song": {
      bridge: {
        text: "Hör die Melodie im Kopf, während du die Akkorde spielst.",
        title: "Erst die Melodie, dann die Akkorde",
      },
      canDo: "Die Akkorde eines Liedes spielen",
      newThing: {
        text: "Zwei Akkorde tragen die Melodie, die du schon kennst.",
        title: "Die andere Hälfte des Liedes",
      },
      result: "Zu diesen Akkorden kann schon jemand singen.",
      skill: "Akkorde zu einem Lied",
      title: "Akkorde zu einer Melodie",
    },
    concert: {
      bridge: {
        text: "Lad jemanden zum Zuhören ein, wenn du magst.",
        title: "Vier Melodien hintereinander",
      },
      canDo: "Mehrere Melodien hintereinander spielen",
      result: "Vier Melodien hintereinander sind ein Konzert.",
      skill: "Ein kleines Konzert",
      title: "Dein erstes Konzert",
    },
    "fifth-note": {
      bridge: { text: "Geh hoch, dreh um und komm zurück.", title: "Alle fünf hintereinander" },
      canDo: "Fünf Töne hoch und wieder runter gehen",
      newThing: {
        text: "Er ist der letzte, der für eine berühmte Melodie fehlt.",
        title: "Ein fünfter Ton",
      },
      result: "Fünf Töne reichen für Hunderte Melodien.",
      skill: "Fünf Töne",
      title: "Fünf Töne",
    },
    "first-chord": {
      bridge: {
        text: "Die Musik wartet, bis deine Finger ihren Platz finden.",
        title: "Nimm dir so viel Zeit, wie du brauchst",
      },
      canDo: "Deinen ersten Akkord spielen",
      newThing: {
        text: "Zusammen sind sie ein Akkord. Setz einen Finger nach dem anderen auf.",
        title: "Mehrere Töne zugleich",
      },
      result: "Finger finden einen Akkord jeden Tag schneller.",
      skill: "Erster Akkord",
      title: "Dein erster Akkord",
    },
    "first-notes": {
      bridge: {
        text: "Lass dir Zeit. Zoonk wartet auf dich.",
        title: "Stell den Bildschirm so hin, dass du ihn siehst",
      },
      canDo: "Drei Töne und den Anfang einer Melodie spielen",
      newThing: {
        text: "Jeder hat seinen Platz. Hör erst zu und finde ihn dann.",
        title: "Drei Töne",
      },
      result: "Diese drei Töne sind der Anfang einer echten Melodie.",
      skill: "Erste Töne",
      title: "Deine ersten Töne",
    },
    "first-sound": {
      bridge: {
        text: "Lass dir Zeit. Zoonk wartet auf dich.",
        title: "Stell den Bildschirm so hin, dass du ihn siehst",
      },
      canDo: "Einen langen, ruhigen Ton erzeugen",
      newThing: { text: "Hör ihn dir einmal an. So soll er klingen.", title: "Ein Ton" },
      result: "Alle fangen mit einem langen Ton an.",
      skill: "Erster Ton",
      title: "Dein erster Ton",
    },
    "four-chords": {
      bridge: {
        text: "Nach dem letzten Akkord geht es mit dem ersten weiter.",
        title: "Immer im Kreis",
      },
      canDo: "Vier Akkorde spielen und wieder von vorn beginnen",
      newThing: {
        text: "Hunderte Lieder kreisen um genau diese vier Akkorde.",
        title: "Die berühmten vier",
      },
      result: "Du wirst diese vier Akkorde bald überall hören.",
      skill: "Vier Akkorde im Kreis",
      title: "Vier Akkorde, Hunderte Lieder",
    },
    "fourth-chord": {
      bridge: { text: "Geh es so langsam an, wie du magst.", title: "Drei Akkorde hintereinander" },
      canDo: "Drei Akkorde hintereinander spielen",
      newThing: { text: "Lass dir Zeit. Ein Finger nach dem anderen.", title: "Noch ein Griff" },
      result: "Jedes Mal, wenn du zurückkommst, sitzt der Griff schneller.",
      skill: "Ein vierter Akkord",
      title: "Ein vierter Akkord",
    },
    "fourth-note": {
      bridge: {
        text: "Der neue Ton kommt erst allein, dann neben einem bekannten.",
        title: "Hoch und wieder runter",
      },
      canDo: "Vier Töne hoch und wieder runter gehen",
      newThing: {
        text: "Er kommt gleich nach den dreien, die du kennst.",
        title: "Ein vierter Ton",
      },
      result: "Die meisten Melodien gehen so, Schritt für Schritt.",
      skill: "Ein vierter Ton",
      title: "Noch ein Ton",
    },
    "happy-birthday": {
      bridge: { text: "Lern es in Teilen, dann halte den Takt.", title: "Für die nächste Feier" },
      canDo: "Zum Geburtstag viel Glück spielen",
      newThing: {
        text: "Das kennst du auswendig. Der große Sprung kommt später.",
        title: "Hör die erste Hälfte",
      },
      result: "Irgendwer hat immer bald Geburtstag.",
      skill: "Zum Geburtstag viel Glück",
      title: "Zum Geburtstag viel Glück",
    },
    "hold-and-rest": {
      bridge: {
        text: "Ein stiller Schlag dauert so lang wie jeder andere.",
        title: "Zähl die Lücken",
      },
      canDo: "Lange Töne halten und in Pausen still bleiben",
      newThing: {
        text: "Eine Pause ist ein Schlag ohne Ton. Zähl einfach weiter.",
        title: "Auch Stille zählt",
      },
      result: "Auch Stille gehört zur Musik.",
      skill: "Lange Töne und Pausen",
      title: "Halten und pausieren",
    },
    "jingle-bells": {
      bridge: {
        text: "Die erste Hälfte kommt mit neuem Schluss zurück.",
        title: "Halb, dann alles",
      },
      canDo: "Den Refrain von Jingle Bells spielen",
      newThing: {
        text: "Du erkennst sie sofort. Sie braucht nur fünf Töne.",
        title: "Hör die erste Hälfte",
      },
      result: "Dieselben Töne kommen immer wieder. Darum bleibt sie im Ohr.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Heute gibt es nichts Neues zu finden. Nur die Reihenfolge ändert sich.",
        title: "Gleiche Töne, neue Reihenfolge",
      },
      canDo: "Einen Ton überspringen und den richtigen treffen",
      newThing: {
        text: "Geh vom ersten Ton zum letzten. Schau hin, bevor du dich bewegst.",
        title: "Über den mittleren hinweg",
      },
      result: "Melodien springen ständig so hin und her.",
      skill: "Einen Ton überspringen",
      title: "Überspring einen Ton",
    },
    leaps: {
      bridge: { text: "Achte auf den nächsten Ton, nicht auf diesen.", title: "Schau voraus" },
      canDo: "Von einem tiefen zu einem hohen Ton springen",
      newThing: {
        text: "Diese Töne liegen nicht nebeneinander. Schau zum nächsten, bevor du loslässt.",
        title: "Mit Sprüngen",
      },
      result: "Wer vorausschaut, springt leichter.",
      skill: "Größere Sprünge",
      title: "Größere Sprünge",
    },
    "left-hand": {
      bridge: {
        text: "Es fühlt sich vielleicht ungeschickt an. Das ist normal.",
        title: "Die rechte Hand hat Pause",
      },
      canDo: "Eine Melodie mit der linken Hand spielen",
      newThing: {
        text: "Es ist dieselbe Melodie für die andere Hand. Fang mit dem Mittelfinger an.",
        title: "Die andere Hand",
      },
      result: "Jede Hand lernt in ihrem eigenen Tempo.",
      skill: "Linke Hand",
      title: "Deine linke Hand",
    },
    "long-and-short": {
      bridge: {
        text: "Kurze Töne sind schnell vorbei. Lange lassen sich Zeit.",
        title: "Lass die langen klingen",
      },
      canDo: "Langen und kurzen Tönen ihre Zeit geben",
      newThing: {
        text: "Ein altes französisches Lied. Manche Töne dauern doppelt so lang wie andere.",
        title: "Hör sie einmal an",
      },
      result: "Lange Töne lassen eine Melodie atmen.",
      skill: "Lange und kurze Töne",
      title: "Lange und kurze Töne",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "Zuerst kommt der Schluss, ganz allein.", title: "Von Anfang bis Ende" },
      canDo: "Eine kurze Melodie von Anfang bis Ende spielen",
      newThing: {
        text: "Vielleicht hast du es schon einmal gesungen. Du kennst schon alle Töne.",
        title: "Hör sie einmal an",
      },
      result: "Eine ganze Melodie, vom ersten bis zum letzten Ton.",
      skill: "Erste Melodie",
      title: "Deine erste Melodie",
    },
    "more-notes": {
      bridge: {
        text: "Er kommt erst allein, dann zwischen bekannten Tönen.",
        title: "Alt und neu zusammen",
      },
      canDo: "Einen neuen Ton zu den bekannten dazunehmen",
      newThing: { text: "Er liegt neben einem, den du schon kennst.", title: "Ein neuer Ton" },
      result: "Jeder neue Ton öffnet die Tür zu mehr Melodien.",
      skill: "Ein neuer Ton",
      title: "Ein neuer Ton",
    },
    "next-notes": {
      bridge: {
        text: "Der letzte Teil ist der Anfang von Zum Geburtstag viel Glück.",
        title: "Ein Lied, das alle kennen",
      },
      canDo: "Den Anfang von Zum Geburtstag viel Glück spielen",
      newThing: {
        text: "Danach hast du alle Töne für die nächsten Melodien.",
        title: "Fast geschafft",
      },
      result: "Alle Töne für die nächsten Melodien sind jetzt da.",
      skill: "Anfang des Geburtstagslieds",
      title: "Der Anfang vom Geburtstagslied",
    },
    "ode-in-time": {
      bridge: {
        text: "Entwischt dir ein Ton, steig beim nächsten wieder ein.",
        title: "Mach weiter",
      },
      canDo: "Eine ganze Melodie im Takt spielen",
      newThing: {
        text: "Der erste Ton bleibt etwas länger. Der nächste ist schnell.",
        title: "Ein langer, ein kurzer",
      },
      result: "Durch Weitermachen wird es Musik.",
      skill: "Eine Melodie im Takt",
      title: "Ode an die Freude im Takt",
    },
    "ode-to-joy": {
      bridge: {
        text: "Beide Hälften sind fast gleich. Nur der Schluss ist anders.",
        title: "Halb, halb, dann alles",
      },
      canDo: "Die Ode an die Freude spielen",
      newThing: {
        text: "Beethovens Melodie braucht nur die fünf Töne, die du kennst.",
        title: "Hör die erste Hälfte",
      },
      result: "Diese Melodie begeistert seit zweihundert Jahren.",
      skill: "Ode an die Freude",
      title: "Ode an die Freude",
    },
    "on-the-beat": {
      bridge: {
        text: "Zähl bis vier, dann geht es los. Verpasst du einen, nimm den nächsten.",
        title: "Jetzt läuft die Musik",
      },
      canDo: "Mit einem ruhigen Takt mitgehen",
      newThing: {
        text: "Jeder Ton fällt auf einen Schlag, wie ein Schritt.",
        title: "Eins, zwei, drei, vier",
      },
      result: "Ein ruhiger Takt lässt die Füße mitwippen.",
      skill: "Den Takt halten",
      title: "Halte den Takt",
    },
    saints: {
      bridge: { text: "Lern es langsam, dann halte den Takt.", title: "Ein Lied zum Marschieren" },
      canDo: "Oh When the Saints spielen",
      newThing: {
        text: "Dieselben paar Töne eröffnen eine Zeile nach der anderen.",
        title: "Hör die erste Hälfte",
      },
      result: "Straßenkapellen marschieren seit hundert Jahren zu diesem Lied.",
      skill: "Oh When the Saints",
      title: "Oh When the Saints",
    },
    "second-chord": {
      bridge: {
        text: "Ein ruhiger Wechsel ist mehr wert als ein schneller.",
        title: "Ein Akkord, dann der andere",
      },
      canDo: "Zwischen zwei Akkorden wechseln",
      newThing: {
        text: "Schau, wohin jeder Finger geht, bevor du dich bewegst.",
        title: "Ein neuer Griff",
      },
      result: "Was heute langsam wechselt, geht bald schnell.",
      skill: "Akkorde wechseln",
      title: "Ein zweiter Akkord",
    },
    "second-note": {
      bridge: {
        text: "Lass dir dazwischen Zeit. Nichts eilt.",
        title: "Erst der eine, dann der andere",
      },
      canDo: "Zwischen zwei Tönen wechseln",
      newThing: { text: "Schau, was sich ändert und was ruhig bleibt.", title: "Ein zweiter Ton" },
      result: "Jede Melodie besteht aus solchen Wechseln.",
      skill: "Zwei Töne",
      title: "Zwei Töne",
    },
    "sixth-note": {
      bridge: {
        text: "Der letzte Teil ist der Anfang von Funkel, funkel, kleiner Stern.",
        title: "Er öffnet eine neue Melodie",
      },
      canDo: "Einen sechsten Ton erreichen und zurückkommen",
      newThing: {
        text: "Er kommt gleich nach den fünfen, die du kennst.",
        title: "Ein Schritt weiter",
      },
      result: "In sechs Tönen stecken einige der bekanntesten Melodien.",
      skill: "Ein sechster Ton",
      title: "Ein sechster Ton",
    },
    steady: {
      bridge: {
        text: "Gib jedem Ton gleich viel Zeit und gleich viel Kraft.",
        title: "Heute ist langsam gut",
      },
      canDo: "Den Klang von Ton zu Ton gleich halten",
      newThing: {
        text: "Lass jeden Ton klingen. Der nächste beginnt, wenn er endet.",
        title: "Lang und gleichmäßig",
      },
      result: "Gleichmäßige Töne klingen in jedem Tempo gut.",
      skill: "Ruhiger Klang",
      title: "Ein ruhiger Klang",
    },
    strum: {
      bridge: {
        text: "Zähl bis vier, dann geht es los. Verpasst du einen, nimm den nächsten.",
        title: "Jetzt läuft die Musik",
      },
      canDo: "Auf jeden Schlag einmal anschlagen",
      newThing: {
        text: "Jeder Anschlag fällt auf einen Schlag, wie ein Schritt.",
        title: "Eins, zwei, drei, vier",
      },
      result: "Ein ruhiger Takt lässt die Füße mitwippen.",
      skill: "Im Takt anschlagen",
      title: "Halte den Takt",
    },
    "strum-twice": {
      bridge: {
        text: "Lass die Hand weiterschwingen, auch zwischen den Anschlägen.",
        title: "Lockeres Handgelenk",
      },
      canDo: "Im Takt nach unten und oben anschlagen",
      newThing: {
        text: "Nach unten auf den Schlag, nach oben dazwischen.",
        title: "Zwei pro Schlag",
      },
      result: "Dieser Schwung steckt in vielen Liedern.",
      skill: "Ab- und Aufschlag",
      title: "Runter und rauf",
    },
    "third-chord": {
      bridge: { text: "Versuch, alle Finger gleichzeitig zu bewegen.", title: "Hin und her" },
      canDo: "Zu einem dritten Akkord wechseln und zurück",
      newThing: {
        text: "Setz einen Finger nach dem anderen auf, dann spiel alles zusammen.",
        title: "Noch ein Griff",
      },
      result: "Drei Akkorde reichen für Tausende Lieder.",
      skill: "Ein dritter Akkord",
      title: "Ein dritter Akkord",
    },
    "third-note": {
      bridge: {
        text: "Der letzte Teil ist der Anfang eines Liedes, das du vielleicht kennst.",
        title: "Jetzt wird es eine Melodie",
      },
      canDo: "Drei Töne und den Anfang einer Melodie spielen",
      newThing: {
        text: "Finde ihn erst allein. Dann kommt er zu den anderen beiden.",
        title: "Ein dritter Ton",
      },
      result: "Diese drei Töne sind der Anfang einer echten Melodie.",
      skill: "Drei Töne",
      title: "Drei Töne, eine Melodie",
    },
    twinkle: {
      bridge: { text: "Dann das ganze Lied, von Anfang bis Ende.", title: "Erst die Mitte" },
      canDo: "Funkel, funkel, kleiner Stern spielen",
      newThing: { text: "Es beginnt und endet gleich.", title: "Hör es einmal an" },
      result: "Es endet, wie es begann. So gibt es weniger zu lernen.",
      skill: "Funkel, funkel, kleiner Stern",
      title: "Funkel, funkel, kleiner Stern",
    },
    "twinkle-in-time": {
      bridge: {
        text: "Beim zweiten Mal geht es etwas schneller.",
        title: "Langsam, dann schneller",
      },
      canDo: "Dasselbe Lied langsam und dann schneller spielen",
      newThing: {
        text: "Es ist das Lied, das du kennst. Jetzt läuft es im Takt.",
        title: "Erst langsam",
      },
      result: "Schnell fängt langsam an.",
      skill: "Schneller werden",
      title: "Kleiner Stern, etwas schneller",
    },
    "two-per-beat": {
      bridge: { text: "Versuch es mit „eins und zwei und“.", title: "Zähl im Kopf" },
      canDo: "Zwei Töne auf einen Schlag bringen",
      newThing: {
        text: "Der Schlag bleibt gleich. Zwei Töne teilen ihn sich.",
        title: "Doppelt so schnell",
      },
      result: "Das war deine erste Melodie, doppelt so schnell.",
      skill: "Zwei Töne pro Schlag",
      title: "Zwei Töne pro Schlag",
    },
    "wide-leaps": {
      bridge: {
        text: "Der letzte Teil ist der Anfang von Amazing Grace.",
        title: "Es geht nach oben",
      },
      canDo: "Vom tiefsten Ton zu einem hohen gehen und zurück",
      newThing: {
        text: "Die Melodie steigt in großen Schritten und kommt wieder herunter.",
        title: "Ein weiter Weg nach oben",
      },
      result: "Große Sprünge geben einer Melodie ihr Gefühl.",
      skill: "Weite Sprünge",
      title: "Von tief nach hoch",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Zum Geburtstag viel Glück",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "Mary hatte ein kleines Lamm",
    "ode-to-joy": "Ode an die Freude",
    twinkle: "Funkel, funkel, kleiner Stern",
    "when-the-saints": "Oh When the Saints",
  },
};
