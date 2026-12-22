/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const pl: LanguageWords = {
  chapters: {
    firstChords: { description: "Graj kilka dźwięków naraz", title: "Pierwsze akordy" },
    firstSounds: {
      description: "Usiądź wygodnie i zagraj pierwsze dźwięki",
      title: "Pierwsze dźwięki",
    },
    firstTune: {
      description: "Długie i krótkie dźwięki oraz melodia Beethovena",
      title: "Pierwsze melodie",
    },
    inTime: { description: "Trzymaj rytm, od wolnego do szybkiego", title: "W rytmie" },
    more: {
      description: "Ostatnie dźwięki potrzebne do wielkich piosenek",
      title: "Więcej dźwięków",
    },
    twoThings: { description: "Nowe ruchy, które otwierają kolejne piosenki", title: "Krok dalej" },
    wholePiece: {
      description: "Od pierwszego dźwięku do ostatniego, dla innych",
      title: "Całe piosenki",
    },
  },
  course: "Od pierwszych dźwięków do całych utworów, po kilka minut",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "Jeśli coś ci umknie, graj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
        },
        "first-sound": {
          body: {
            picture: "Zaokrąglona dłoń na końcu smyczka",
            text: "Trzymaj smyczek jak małego ptaka. Opuść ramiona.",
            title: "Trzymaj lekko",
          },
          newThing: {
            text: "Najgrubsza linia to twoja najgrubsza struna. Puste kółko oznacza brak palca.",
            title: "Jeden dźwięk",
          },
        },
        "fourth-note": {
          body: {
            text: "Jeśli brzmi trochę nieczysto, przesuń palec o włos.",
            title: "Zaufaj uchu",
          },
        },
        leaps: {
          body: {
            text: "Przy zmianie struny pochyla się lekko cała ręka. Smyczek zostaje prosto.",
            title: "Pochyl rękę",
          },
        },
        "long-and-short": {
          body: {
            text: "Na długich dźwiękach prowadź go wolno, żeby starczył do końca.",
            title: "Oszczędzaj smyczek",
          },
        },
        "second-note": {
          body: {
            text: "Prowadź smyczek powoli i poziomo. Jego ciężar sam robi dźwięk.",
            title: "Jedna prosta linia",
          },
          newThing: {
            text: "Liczby to twoje palce, licząc od wskazującego.",
            title: "Drugi dźwięk",
          },
        },
        "third-note": {
          body: {
            text: "Niech lądują jak małe młoteczki, a potem się rozluźnią.",
            title: "Upuszczaj palce",
          },
        },
        "two-per-beat": {
          body: {
            text: "Szybkim dźwiękom wystarczy krótki ruch, blisko środka.",
            title: "Mniej smyczka",
          },
        },
      },
      prompt: "Zagraj to, co widzisz.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "Jeśli coś ci umknie, graj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
        },
        "fifth-note": {
          body: {
            text: "Zmęczone usta to na początku normalne. Zrób krótką przerwę, gdy trzeba.",
            title: "Daj ustom odpocząć",
          },
        },
        "first-sound": {
          body: {
            picture: "Ktoś dmucha w ustnik, widok z boku",
            text: "Zamknij usta i dmuchaj, aż zaczną drgać. Potem zrób to samo w ustniku.",
            title: "Najpierw zabrzęcz ustami",
          },
        },
        leaps: {
          body: {
            text: "Żeby wejść wyżej, dmuchaj szybciej. Mocniejszy nacisk na usta nie pomaga.",
            title: "Szybsze powietrze, wyższy dźwięk",
          },
        },
        "long-and-short": {
          body: {
            text: "Dmuchaj przez cały dźwięk, aż do jego końca.",
            title: "Niech powietrze płynie",
          },
        },
        "second-note": {
          body: {
            text: "Napełnij brzuch, ramiona bez ruchu. Dużo powietrza daje pełny dźwięk.",
            title: "Oddychaj nisko",
          },
        },
        "third-note": {
          body: {
            text: "Ten sam układ ręki może dać kilka dźwięków. Szybsze usta dają wyższy.",
            title: "Wybierają usta",
          },
        },
        "two-per-beat": {
          body: {
            text: "Język zaczyna każdy dźwięk, a powietrze płynie dalej.",
            title: "Mów „ta-ta”",
          },
        },
      },
      prompt: "Zagraj to, co widzisz.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "Jeśli coś ci umknie, graj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
        },
        "first-chord": {
          body: {
            text: "Stawiaj je na czubkach. Wrażliwe opuszki to na początku normalne, ból nie.",
            title: "Zaokrąglij palce",
          },
          newThing: {
            text: "Najgrubsza linia to twoja najgrubsza struna, puste kółko oznacza brak palca. Liczby to twoje palce, licząc od wskazującego.",
            title: "Kilka dźwięków naraz",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Ktoś siedzi z instrumentem na nodze, jedną ręką na gryfie, a drugą nad strunami",
            text: "Usiądź prosto i lekko przytul instrument. Opuść ramiona.",
            title: "Oprzyj go na nodze",
          },
          newThing: {
            text: "Najgrubsza linia to twoja najgrubsza struna, puste kółko oznacza brak palca. Liczby to twoje palce, licząc od wskazującego.",
            title: "Trzy dźwięki",
          },
        },
        "fourth-note": {
          body: {
            text: "Niech leży swobodnie za gryfem. Spięta dłoń szybko się męczy.",
            title: "Luźny kciuk",
          },
        },
        leaps: {
          body: {
            text: "Dłoń, która szarpie, zostaje blisko. Wystarczą małe ruchy.",
            title: "Szarpnij delikatnie",
          },
        },
        steady: {
          body: {
            text: "Trzymaj się blisko metalowego paska przed palcem. Tam potrzeba mniej siły.",
            title: "Dociskaj opuszką",
          },
        },
        strum: {
          body: {
            text: "Niech będzie luźna. Jej ciężar robi prawie całą robotę.",
            title: "Pozwól ręce opaść",
          },
        },
      },
      prompt: "Zagraj to, co widzisz.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "Jeśli coś ci umknie, graj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
        },
        "first-chord": {
          body: {
            text: "Naciśnij klawisze w tej samej chwili, jakby były jednym.",
            title: "Wszystkie naraz",
          },
        },
        "first-notes": {
          body: {
            picture: "Dłoń z zaokrąglonymi palcami na klawiszach",
            text: "Usiądź prosto, jakby w dłoni leżała mała piłka. Nadgarstki niech będą luźne.",
            title: "Zaokrąglij palce",
          },
          newThing: { text: "Liczby to twoje palce, licząc od kciuka.", title: "Trzy dźwięki" },
        },
        "four-chords": {
          newThing: { text: "Z nim masz akordy do setek piosenek.", title: "Ostatni z czwórki" },
        },
        leaps: {
          body: {
            text: "Trzymaj palce blisko klawiszy, nawet gdy skaczesz.",
            title: "Zostań blisko",
          },
        },
        "sixth-note": {
          newThing: { text: "Otwórz trochę dłoń, żeby go sięgnąć.", title: "Krok dalej" },
        },
        steady: {
          body: {
            text: "Trzymaj klawisz do następnego dźwięku. Gdy puścisz, dźwięk ucichnie.",
            title: "Naciśnij i zostań",
          },
        },
        strum: {
          canDo: "Grać akord na każdą miarę",
          newThing: {
            text: "Każdy akord wypada na miarę, jak krok.",
            title: "Raz, dwa, trzy, cztery",
          },
          skill: "Akordy w rytmie",
          title: "Trzymaj rytm",
        },
        "strum-twice": {
          bridge: { text: "Zostań blisko klawiszy i lekko sprężynuj.", title: "Luźny nadgarstek" },
          canDo: "Zagrać akord dwa razy na jedną miarę",
          newThing: { text: "Miara się nie zmienia. Akord brzmi dwa razy.", title: "Dwa na miarę" },
          result: "Lekkie sprężynowanie napędza piosenkę.",
          skill: "Szybkie akordy",
          title: "Dwa akordy na miarę",
        },
      },
      prompt: "Zagraj to, co widzisz.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Zaśpiewać Amazing Grace" },
        concert: {
          body: {
            text: "Jeśli coś ci umknie, śpiewaj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
          canDo: "Zaśpiewać kilka melodii pod rząd",
        },
        "fifth-note": {
          body: {
            text: "Niech szczęka będzie luźna. Jeśli coś się napina, śpiewaj ciszej.",
            title: "Wysoko bez siły",
          },
        },
        "first-notes": {
          body: {
            picture: "Ktoś stoi prosto i śpiewa, z ręką nisko na brzuchu",
            text: "Napełnij brzuch, ramiona bez ruchu. Nigdy nie musisz śpiewać na siłę.",
            title: "Stań prosto, oddychaj nisko",
          },
          bridge: {
            text: "Zanuć wygodny dźwięk, a zaczniemy od niego.",
            title: "Zacznij tam, gdzie łatwo",
          },
          canDo: "Zaśpiewać trzy dźwięki i początek melodii",
          newThing: {
            text: "Każdy jest trochę niższy od poprzedniego. Najpierw posłuchaj, potem powtórz głosem.",
            title: "Trzy dźwięki",
          },
        },
        "happy-birthday": { canDo: "Zaśpiewać Happy Birthday" },
        "jingle-bells": { canDo: "Zaśpiewać refren Jingle Bells" },
        leaps: {
          body: {
            text: "Wyobraź sobie następny dźwięk, a potem do niego idź.",
            title: "Usłysz, zanim zaśpiewasz",
          },
        },
        "long-and-short": {
          body: {
            text: "Nabierz cicho powietrza tam, gdzie melodia przystaje.",
            title: "Oddychaj między wersami",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Zaśpiewać krótką melodię od początku do końca" },
        "next-notes": { canDo: "Zaśpiewać początek Happy Birthday" },
        "ode-in-time": { canDo: "Zaśpiewać całą melodię w rytmie" },
        "ode-to-joy": { canDo: "Zaśpiewać Odę do radości" },
        saints: { canDo: "Zaśpiewać When the Saints Go Marching In" },
        steady: {
          body: { text: "Otwórz usta i pozwól powietrzu płynąć do końca.", title: "Śpiewaj „a”" },
        },
        twinkle: { canDo: "Zaśpiewać Twinkle, Twinkle, Little Star" },
        "twinkle-in-time": { canDo: "Zaśpiewać tę samą melodię wolno, potem szybciej" },
        "two-per-beat": {
          body: { text: "Szybkie dźwięki są wtedy czyste i łatwe.", title: "Śpiewaj „la-la-la”" },
        },
      },
      prompt: "Zaśpiewaj to, co widzisz.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "Jeśli coś ci umknie, graj dalej. Mało kto to zauważy.",
            title: "Weź oddech",
          },
        },
        "fifth-note": {
          body: {
            text: "Zmęczone usta to na początku normalne. Zrób krótką przerwę, gdy trzeba.",
            title: "Daj ustom odpocząć",
          },
        },
        "first-sound": {
          body: {
            picture: "Ktoś gra z instrumentem przy ustach, trzymając go obiema rękami",
            text: "Oddychaj nisko i dmuchaj łagodnie. Miękko i równo jest lepsze niż głośno.",
            title: "Mały, równy strumień",
          },
        },
        leaps: {
          body: {
            text: "Niektóre skoki ruszają wieloma palcami. Niech wszystkie ruszą w tej samej chwili.",
            title: "Wszystkie razem",
          },
        },
        "long-and-short": {
          body: {
            text: "Dmuchaj przez cały dźwięk, aż do jego końca.",
            title: "Niech powietrze płynie",
          },
        },
        "second-note": {
          body: {
            text: "Używaj miękkich opuszek. Najmniejsza szczelina zmienia dźwięk.",
            title: "Bez szczelin",
          },
        },
        "third-note": {
          body: {
            text: "Niech wiszą tuż nad swoim miejscem. Duże ruchy cię spowalniają.",
            title: "Palce blisko",
          },
        },
        "two-per-beat": {
          body: {
            text: "Język zaczyna każdy dźwięk, a powietrze płynie dalej.",
            title: "Mów „ta-ta”",
          },
        },
      },
      prompt: "Zagraj to, co widzisz.",
    },
  },
  instruments: {
    accordion: { aliases: ["akordeon klawiszowy"], name: "Akordeon" },
    altoSax: { aliases: ["sax", "saksofon"], name: "Saksofon altowy" },
    bassGuitar: { aliases: ["bas", "basówka"], name: "Gitara basowa" },
    bassoon: { aliases: [], name: "Fagot" },
    cello: { aliases: [], name: "Wiolonczela" },
    clarinet: { aliases: [], name: "Klarnet" },
    doubleBass: { aliases: [], name: "Kontrabas" },
    flute: { aliases: ["flet"], name: "Flet poprzeczny" },
    frenchHorn: { aliases: ["róg", "róg francuski"], name: "Waltornia" },
    guitar: {
      aliases: ["gitara akustyczna", "gitara klasyczna", "gitara elektryczna"],
      name: "Gitara",
    },
    mandolin: { aliases: [], name: "Mandolina" },
    oboe: { aliases: [], name: "Obój" },
    piano: { aliases: ["fortepian", "keyboard", "pianino cyfrowe", "klawisze"], name: "Pianino" },
    piccolo: { aliases: ["piccolo", "pikolo"], name: "Flet piccolo" },
    sopranoSax: { aliases: [], name: "Saksofon sopranowy" },
    tenorSax: { aliases: [], name: "Saksofon tenorowy" },
    trombone: { aliases: ["puzon suwakowy"], name: "Puzon" },
    trumpet: { aliases: [], name: "Trąbka" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: ["uke"], name: "Ukulele" },
    viola: { aliases: [], name: "Altówka" },
    violin: { aliases: [], name: "Skrzypce" },
    voice: { aliases: ["śpiewanie", "śpiewać", "głos", "wokal"], name: "Śpiew" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Ta melodia brzmi najlepiej bez pośpiechu.", title: "Wolno i łagodnie" },
      canDo: "Zagrać Amazing Grace",
      newThing: {
        text: "Ta kołysze się trójkami: raz, dwa, trzy.",
        title: "Posłuchaj pierwszej połowy",
      },
      result: "W wolnych melodiach rośnie twoje brzmienie.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: { text: "Reszta idzie za twoimi równymi dźwiękami.", title: "To ty trzymasz całość" },
      canDo: "Zagrać niską partię piosenki",
      newThing: { text: "Te dźwięki niosą piosenkę od dołu.", title: "Niska partia" },
      result: "Ta partia trzyma cały zespół razem.",
      skill: "Linia basu",
      title: "Linia basu",
    },
    "change-in-time": {
      bridge: { text: "Licz dalej, gdy palce się przesuwają.", title: "Wykorzystaj pustą miarę" },
      canDo: "Zmieniać akordy bez gubienia rytmu",
      newThing: { text: "Pusta miara jest na twoją zmianę.", title: "Miara na ruch" },
      result: "Równy rytm jest ważniejszy niż idealny akord.",
      skill: "Zmiana w rytmie",
      title: "Zmień w rytmie",
    },
    "chord-song": {
      bridge: {
        text: "Słuchaj melodii w głowie, gdy grasz akordy.",
        title: "Najpierw melodia, potem akordy",
      },
      canDo: "Zagrać akordy piosenki",
      newThing: {
        text: "Dwa akordy niosą melodię, którą już znasz.",
        title: "Druga połowa piosenki",
      },
      result: "Przy tych akordach ktoś może już śpiewać.",
      skill: "Akordy do piosenki",
      title: "Akordy do melodii",
    },
    concert: {
      bridge: {
        text: "Zaproś kogoś do słuchania, jeśli chcesz.",
        title: "Cztery melodie pod rząd",
      },
      canDo: "Zagrać kilka melodii pod rząd",
      result: "Cztery melodie pod rząd to już koncert.",
      skill: "Mały koncert",
      title: "Twój pierwszy koncert",
    },
    "fifth-note": {
      bridge: { text: "Idź w górę, zawróć i zejdź.", title: "Cała piątka po kolei" },
      canDo: "Wejść o pięć dźwięków i wrócić",
      newThing: { text: "To ostatni, którego brakuje do słynnej melodii.", title: "Piąty dźwięk" },
      result: "Pięć dźwięków wystarcza na setki melodii.",
      skill: "Pięć dźwięków",
      title: "Pięć dźwięków",
    },
    "first-chord": {
      bridge: {
        text: "Muzyka czeka, aż palce znajdą swoje miejsca.",
        title: "Masz tyle czasu, ile chcesz",
      },
      canDo: "Zagrać pierwszy akord",
      newThing: {
        text: "Razem tworzą akord. Ustawiaj palce po jednym.",
        title: "Kilka dźwięków naraz",
      },
      result: "Z każdym dniem palce szybciej znajdują akord.",
      skill: "Pierwszy akord",
      title: "Twój pierwszy akord",
    },
    "first-notes": {
      bridge: {
        text: "Nie spiesz się. Zoonk na ciebie poczeka.",
        title: "Postaw ekran tak, żeby był dobrze widoczny",
      },
      canDo: "Zagrać trzy dźwięki i początek melodii",
      newThing: {
        text: "Każdy ma swoje miejsce. Najpierw posłuchaj, potem go znajdź.",
        title: "Trzy dźwięki",
      },
      result: "Te trzy dźwięki to początek prawdziwej melodii.",
      skill: "Pierwsze dźwięki",
      title: "Twoje pierwsze dźwięki",
    },
    "first-sound": {
      bridge: {
        text: "Nie spiesz się. Zoonk na ciebie poczeka.",
        title: "Postaw ekran tak, żeby był dobrze widoczny",
      },
      canDo: "Wydobyć jeden długi, równy dźwięk",
      newThing: { text: "Posłuchaj go raz. Tak ma brzmieć.", title: "Jeden dźwięk" },
      result: "Każdy zaczyna od jednego długiego dźwięku.",
      skill: "Pierwszy dźwięk",
      title: "Twój pierwszy dźwięk",
    },
    "four-chords": {
      bridge: { text: "Po ostatnim akordzie zacznij znów od pierwszego.", title: "W kółko" },
      canDo: "Przejść cztery akordy i zacząć od nowa",
      newThing: {
        text: "Setki piosenek krążą wokół tych czterech akordów.",
        title: "Słynna czwórka",
      },
      result: "Niedługo usłyszysz te cztery akordy wszędzie.",
      skill: "Cztery akordy w kółko",
      title: "Cztery akordy, setki piosenek",
    },
    "fourth-chord": {
      bridge: { text: "Graj tak wolno, jak chcesz.", title: "Trzy akordy po kolei" },
      canDo: "Zagrać trzy akordy po kolei",
      newThing: { text: "Nie spiesz się. Palec po palcu.", title: "Jeszcze jeden układ" },
      result: "Za każdym powrotem układ przychodzi szybciej.",
      skill: "Czwarty akord",
      title: "Czwarty akord",
    },
    "fourth-note": {
      bridge: {
        text: "Nowy dźwięk najpierw jest sam, potem obok znanego.",
        title: "W górę i z powrotem",
      },
      canDo: "Wejść o cztery dźwięki i wrócić",
      newThing: { text: "Jest zaraz po trzech, które znasz.", title: "Czwarty dźwięk" },
      result: "Większość melodii idzie tak, krok po kroku.",
      skill: "Czwarty dźwięk",
      title: "Jeszcze jeden dźwięk",
    },
    "happy-birthday": {
      bridge: {
        text: "Naucz się jej po kawałku, potem trzymaj rytm.",
        title: "Na najbliższe przyjęcie",
      },
      canDo: "Zagrać Happy Birthday",
      newThing: {
        text: "Tę znasz na pamięć. Duży skok będzie później.",
        title: "Posłuchaj pierwszej połowy",
      },
      result: "Zawsze zbliżają się czyjeś urodziny.",
      skill: "Happy Birthday",
      title: "Happy Birthday",
    },
    "hold-and-rest": {
      bridge: { text: "Cicha miara trwa tyle samo co każda inna.", title: "Policz przerwy" },
      canDo: "Trzymać długie dźwięki i milczeć w pauzach",
      newThing: { text: "Pauza to miara bez dźwięku. Licz dalej.", title: "Cisza też się liczy" },
      result: "Cisza też jest częścią muzyki.",
      skill: "Długie dźwięki i pauzy",
      title: "Trzymaj i odpocznij",
    },
    "jingle-bells": {
      bridge: {
        text: "Pierwsza połowa wraca z nowym zakończeniem.",
        title: "Połowa, potem całość",
      },
      canDo: "Zagrać refren Jingle Bells",
      newThing: {
        text: "Od razu ją poznasz. Wystarczy jej pięć dźwięków.",
        title: "Posłuchaj pierwszej połowy",
      },
      result: "Te same dźwięki ciągle wracają. Dlatego wpada w ucho.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Dziś nie szukasz niczego nowego. Zmienia się tylko kolejność.",
        title: "Te same dźwięki, inna kolejność",
      },
      canDo: "Przeskoczyć dźwięk i trafić we właściwy",
      newThing: {
        text: "Przejdź od pierwszego dźwięku do ostatniego. Spójrz, zanim się ruszysz.",
        title: "Nad środkowym",
      },
      result: "Melodie ciągle tak skaczą.",
      skill: "Przeskakiwanie dźwięku",
      title: "Przeskocz dźwięk",
    },
    leaps: {
      bridge: { text: "Patrz na następny dźwięk, nie na ten.", title: "Patrz do przodu" },
      canDo: "Skoczyć z niskiego dźwięku na wysoki",
      newThing: {
        text: "Te dźwięki nie sąsiadują ze sobą. Spójrz na następny, zanim puścisz ten.",
        title: "Skokami",
      },
      result: "Gdy patrzysz do przodu, skoki robią się mniejsze.",
      skill: "Większe skoki",
      title: "Większe skoki",
    },
    "left-hand": {
      bridge: { text: "Może być niezręcznie. To normalne.", title: "Prawa ręka odpoczywa" },
      canDo: "Zagrać melodię lewą ręką",
      newThing: {
        text: "To ta sama melodia, tylko dla drugiej ręki. Zacznij od środkowego palca.",
        title: "Druga ręka",
      },
      result: "Każda ręka uczy się we własnym tempie.",
      skill: "Lewa ręka",
      title: "Twoja lewa ręka",
    },
    "long-and-short": {
      bridge: {
        text: "Krótkie mijają szybko. Długim nigdzie się nie spieszy.",
        title: "Niech długie trwają",
      },
      canDo: "Dać długim i krótkim dźwiękom ich czas",
      newThing: {
        text: "To stara francuska piosenka. Niektóre dźwięki trwają dwa razy dłużej.",
        title: "Posłuchaj raz",
      },
      result: "Długie dźwięki pozwalają melodii oddychać.",
      skill: "Długie i krótkie dźwięki",
      title: "Długie i krótkie dźwięki",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "Najpierw zakończenie, osobno.", title: "Od początku do końca" },
      canDo: "Zagrać krótką melodię od początku do końca",
      newThing: {
        text: "Może już znasz tę piosenkę. Na pewno znasz wszystkie jej dźwięki.",
        title: "Posłuchaj raz",
      },
      result: "Cała melodia, od pierwszego dźwięku do ostatniego.",
      skill: "Pierwsza melodia",
      title: "Twoja pierwsza melodia",
    },
    "more-notes": {
      bridge: {
        text: "Najpierw jest sam, potem wśród znanych dźwięków.",
        title: "Nowy ze znanymi",
      },
      canDo: "Dodać nowy dźwięk do znanych",
      newThing: { text: "Leży obok takiego, który już znasz.", title: "Nowy dźwięk" },
      result: "Każdy nowy dźwięk otwiera drzwi do kolejnych melodii.",
      skill: "Nowy dźwięk",
      title: "Nowy dźwięk",
    },
    "next-notes": {
      bridge: {
        text: "Ostatnia część to początek Happy Birthday.",
        title: "Piosenka, którą znają wszyscy",
      },
      canDo: "Zagrać początek Happy Birthday",
      newThing: {
        text: "Potem masz wszystkie dźwięki do następnych melodii.",
        title: "Już prawie",
      },
      result: "Wszystkie dźwięki do następnych melodii już są.",
      skill: "Początek Happy Birthday",
      title: "Początek Happy Birthday",
    },
    "ode-in-time": {
      bridge: {
        text: "Jeśli dźwięk ci umknie, dołącz przy następnym.",
        title: "Nie zatrzymuj się",
      },
      canDo: "Zagrać całą melodię w rytmie",
      newThing: {
        text: "Pierwszy dźwięk trwa trochę dłużej. Następny jest szybki.",
        title: "Długi i krótki",
      },
      result: "To właśnie granie dalej robi z tego muzykę.",
      skill: "Melodia w rytmie",
      title: "Oda do radości w rytmie",
    },
    "ode-to-joy": {
      bridge: {
        text: "Obie połowy są prawie takie same. Inne jest tylko zakończenie.",
        title: "Połowa, połowa, potem całość",
      },
      canDo: "Zagrać Odę do radości",
      newThing: {
        text: "Melodia Beethovena to tylko pięć dźwięków, które znasz.",
        title: "Posłuchaj pierwszej połowy",
      },
      result: "Ta melodia porusza ludzi od dwustu lat.",
      skill: "Oda do radości",
      title: "Oda do radości",
    },
    "on-the-beat": {
      bridge: {
        text: "Policz do czterech i wchodzisz. Jeśli jeden ci umknie, złap następny.",
        title: "Teraz muzyka idzie",
      },
      canDo: "Nadążać za równym rytmem",
      newThing: {
        text: "Każdy dźwięk wypada na miarę, jak krok.",
        title: "Raz, dwa, trzy, cztery",
      },
      result: "Przy równym rytmie noga sama tupie.",
      skill: "Trzymanie rytmu",
      title: "Trzymaj rytm",
    },
    saints: {
      bridge: { text: "Naucz się jej powoli, potem trzymaj rytm.", title: "Piosenka do marszu" },
      canDo: "Zagrać When the Saints Go Marching In",
      newThing: {
        text: "Te same dźwięki zaczynają wers za wersem.",
        title: "Posłuchaj pierwszej połowy",
      },
      result: "Uliczne orkiestry maszerują przy niej od stu lat.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "Spokojna zmiana jest ważniejsza niż szybka.",
        title: "Jeden akord, potem drugi",
      },
      canDo: "Przechodzić między dwoma akordami",
      newThing: {
        text: "Zobacz, dokąd idzie każdy palec, zanim się ruszysz.",
        title: "Nowy układ",
      },
      result: "Dzisiejsze wolne zmiany będą kiedyś szybkie.",
      skill: "Zmiana akordów",
      title: "Drugi akord",
    },
    "second-note": {
      bridge: { text: "Nie spiesz się między nimi. Masz czas.", title: "Jeden, potem drugi" },
      canDo: "Przechodzić między dwoma dźwiękami",
      newThing: { text: "Zobacz, co się zmienia, a co zostaje w miejscu.", title: "Drugi dźwięk" },
      result: "Każda melodia składa się z takich przejść.",
      skill: "Dwa dźwięki",
      title: "Dwa dźwięki",
    },
    "sixth-note": {
      bridge: {
        text: "Ostatnia część to początek Twinkle, Twinkle, Little Star.",
        title: "Otwiera nową melodię",
      },
      canDo: "Sięgnąć po szósty dźwięk i wrócić",
      newThing: { text: "Jest zaraz po pięciu, które znasz.", title: "Krok dalej" },
      result: "W sześciu dźwiękach mieszczą się jedne z najbardziej znanych melodii.",
      skill: "Szósty dźwięk",
      title: "Szósty dźwięk",
    },
    steady: {
      bridge: {
        text: "Daj każdemu dźwiękowi tyle samo czasu i siły.",
        title: "Dziś lepiej powoli",
      },
      canDo: "Utrzymać takie samo brzmienie od dźwięku do dźwięku",
      newThing: {
        text: "Niech każdy dźwięk wybrzmi. Następny zaczyna się, gdy ten się kończy.",
        title: "Długo i równo",
      },
      result: "Równe dźwięki brzmią dobrze w każdym tempie.",
      skill: "Równy dźwięk",
      title: "Równy dźwięk",
    },
    strum: {
      bridge: {
        text: "Policz do czterech i wchodzisz. Jeśli jedno ci umknie, złap następne.",
        title: "Teraz muzyka idzie",
      },
      canDo: "Uderzać w struny raz na każdą miarę",
      newThing: {
        text: "Każde uderzenie wypada na miarę, jak krok.",
        title: "Raz, dwa, trzy, cztery",
      },
      result: "Przy równym rytmie noga sama tupie.",
      skill: "Uderzenia w rytmie",
      title: "Trzymaj rytm",
    },
    "strum-twice": {
      bridge: {
        text: "Niech ręka cały czas się kołysze, także między uderzeniami.",
        title: "Luźny nadgarstek",
      },
      canDo: "Uderzać w dół i w górę w rytmie",
      newThing: { text: "W dół na miarę, w górę pomiędzy.", title: "Dwa na miarę" },
      result: "To kołysanie słychać w wielu piosenkach.",
      skill: "Uderzenia w dół i w górę",
      title: "W dół i w górę",
    },
    "third-chord": {
      bridge: {
        text: "Spróbuj ruszać wszystkimi palcami jednocześnie.",
        title: "Tam i z powrotem",
      },
      canDo: "Przejść do trzeciego akordu i wrócić",
      newThing: {
        text: "Ustawiaj palce po jednym, potem zagraj wszystko razem.",
        title: "Kolejny układ",
      },
      result: "Trzy akordy wystarczą na tysiące piosenek.",
      skill: "Trzeci akord",
      title: "Trzeci akord",
    },
    "third-note": {
      bridge: {
        text: "Ostatnia część to początek piosenki, którą może znasz.",
        title: "Teraz to melodia",
      },
      canDo: "Zagrać trzy dźwięki i początek melodii",
      newThing: {
        text: "Najpierw znajdź go osobno. Potem dołączy do dwóch pozostałych.",
        title: "Trzeci dźwięk",
      },
      result: "Te trzy dźwięki to początek prawdziwej melodii.",
      skill: "Trzy dźwięki",
      title: "Trzy dźwięki, jedna melodia",
    },
    twinkle: {
      bridge: { text: "Potem cała melodia, od początku do końca.", title: "Najpierw środek" },
      canDo: "Zagrać Twinkle, Twinkle, Little Star",
      newThing: { text: "Zaczyna się i kończy tak samo.", title: "Posłuchaj raz" },
      result: "Kończy się tak, jak się zaczęła, więc jest mniej do nauki.",
      skill: "Twinkle, Twinkle, Little Star",
      title: "Twinkle, Twinkle, Little Star",
    },
    "twinkle-in-time": {
      bridge: { text: "Za drugim razem idzie trochę szybciej.", title: "Wolno, potem szybciej" },
      canDo: "Zagrać tę samą melodię wolno, potem szybciej",
      newThing: { text: "To melodia, którą znasz. Teraz idzie w rytmie.", title: "Najpierw wolno" },
      result: "Szybko zaczyna się od powoli.",
      skill: "Nabieranie tempa",
      title: "Znana melodia, trochę szybciej",
    },
    "two-per-beat": {
      bridge: { text: "Spróbuj „raz i dwa i” w trakcie.", title: "Licz w głowie" },
      canDo: "Zmieścić dwa dźwięki w jednej mierze",
      newThing: {
        text: "Miara się nie zmienia. Dzielą ją dwa dźwięki.",
        title: "Dwa razy szybciej",
      },
      result: "To była twoja pierwsza melodia, dwa razy szybciej.",
      skill: "Dwa dźwięki na miarę",
      title: "Dwa dźwięki na miarę",
    },
    "wide-leaps": {
      bridge: { text: "Ostatnia część to początek Amazing Grace.", title: "Czas na wspinaczkę" },
      canDo: "Przejść od najniższego dźwięku do wysokiego i wrócić",
      newThing: {
        text: "Melodia wspina się dużymi krokami, potem schodzi.",
        title: "Długa droga w górę",
      },
      result: "Wielkie skoki dają melodii uczucie.",
      skill: "Szerokie skoki",
      title: "Od niskich do wysokich",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "Happy Birthday",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "Mary miała małego baranka",
    "ode-to-joy": "Oda do radości",
    twinkle: "Twinkle, Twinkle, Little Star",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
