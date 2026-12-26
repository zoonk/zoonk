/* oxlint-disable max-lines -- The groups of one law, in every language it’s read in. */
import { type LawGroup } from "../../requirement-contract";
import {
  GERMANY_PREVENTION,
  GERMANY_PREVENTION_GUIDE,
  GERMANY_SAFETY,
  GERMANY_YOUNG_PEOPLE,
} from "../de/safety-texts";
import { SPAIN_SAFETY } from "../es/safety-texts";
import { FRANCE_SAFETY, FRANCE_SAFETY_ACCIDENTS, FRANCE_SAFETY_WHEN } from "../fr/safety-texts";
import { PORTUGAL_SAFETY } from "../pt/safety-texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_SAFETY, ITALY_SAFETY_HOURS, ITALY_TOURISM } from "./italy-texts";
import { FRANCE, GERMANY, ITALY, POLAND, PORTUGAL, SPAIN } from "./places";
import { POLAND_LABOR_CODE, POLAND_SAFETY } from "./poland-texts";
import { SPAIN_WHEN_NEEDED, cite } from "./safety-claims";
import { SAFETY_DIRECTIVE } from "./safety-texts";
import { EVERYBODY, NEW_DANGERS, WHEN_NEEDED } from "./words";

export const SIX_HOURS = {
  de: "Mindestens 6 Stunden.",
  en: "At least 6 hours.",
  es: "Al menos 6 horas.",
  fr: "Au moins 6 heures.",
  it: "Almeno 6 ore.",
  pl: "Co najmniej 6 godzin.",
  pt: "Pelo menos 6 horas.",
};

export const ITALY_FIRST: LawGroup["first"][number] = {
  countedFrom: "firstDay",
  for: ITALY,
  from: [
    cite(ITALY_SAFETY, "art. 37, comma 4"),
    cite(ITALY_TOURISM, "art. 1-bis"),
    cite(ITALY_SAFETY, "art. 37, comma 4-bis"),
  ],
  kind: "says",
  limits: [{ days: 0 }],
  words: {
    de: "Restaurants, Hotels und einfache Saisonarbeit auf dem Land haben 30 Tage, um sie abzuschließen. Kurze Saisonverträge haben weniger Zeit.",
    en: "Restaurants, hotels and simple seasonal farm work have 30 days to finish it. Short seasonal contracts have less time.",
    es: "Los restaurantes, los hoteles y el trabajo agrícola sencillo de temporada tienen 30 días para terminarla. Los contratos cortos de temporada, menos.",
    fr: "Les restaurants, les hôtels et le travail agricole saisonnier simple ont 30 jours pour la terminer. Les contrats saisonniers courts ont moins de temps.",
    it: "Ristoranti, bar, alberghi e lavori agricoli stagionali semplici hanno 30 giorni per concluderla. I contratti stagionali brevi hanno meno tempo.",
    pl: "Restauracje, hotele i proste sezonowe prace rolne mają 30 dni na jej ukończenie. Krótkie umowy sezonowe mają mniej czasu.",
    pt: "Os restaurantes, os hotéis e o trabalho agrícola sazonal simples têm 30 dias para a terminar. Os contratos sazonais curtos têm menos tempo.",
  },
};

/** Its law ties the day to telling people about the dangers, so none is made of it for the training. */
export const PORTUGAL_FIRST: LawGroup["first"][number] = {
  countedFrom: "event",
  for: PORTUGAL,
  from: [cite(PORTUGAL_SAFETY, "artigo 19.º, n.º 2")],
  kind: "says",
  limits: [],
  words: {
    de: "Für die Schulung nennt das Gesetz keinen Tag. Über die Gefahren informiert ihr bei der Einstellung.",
    en: "The law names no day for the training. People are told about the dangers when they’re hired.",
    es: "La ley no da un plazo para la formación. De los riesgos se informa al contratar.",
    fr: "La loi ne donne pas de date pour la formation. On informe des risques à l’embauche.",
    it: "La legge non indica una data per la formazione. Dei rischi si informa all’assunzione.",
    pl: "Ustawa nie podaje terminu szkolenia. O zagrożeniach informuje się przy zatrudnieniu.",
    pt: "A lei não indica um dia para a formação. Sobre os riscos, informa-se na admissão.",
  },
};

export const PORTUGAL_AGAIN: LawGroup["again"][number] = {
  for: PORTUGAL,
  from: [cite(PORTUGAL_SAFETY, "artigo 20.º, n.º 2")],
  kind: "says",
  months: "inWords",
  words: {
    de: "Das Gesetz nennt keine Zahl. Wer Aufgaben in der Sicherheit hat, wird laufend geschult.",
    en: "The law gives no number. Whoever is given safety duties keeps being trained.",
    es: "La ley no da un número. Quien tiene tareas de seguridad se forma de manera permanente.",
    fr: "La loi ne donne pas de chiffre. Qui est chargé de la sécurité est formé en continu.",
    it: "La legge non dà un numero. Chi ha compiti di sicurezza si forma in modo permanente.",
    pl: "Ustawa nie podaje liczby. Osoby z zadaniami bhp szkolą się stale.",
    pt: "A lei não dá um número. Quem tem funções de segurança recebe formação permanente.",
  },
};

export const FRANCE_AFTER_ABSENCE: LawGroup["starts"][number] = {
  for: FRANCE,
  from: [cite(FRANCE_SAFETY, "L4141-2")],
  kind: "says",
  words: {
    de: "Nach mindestens 21 Tagen Arbeitsausfall, wenn der Betriebsarzt es verlangt",
    en: "After 21 days off work or more, when the company doctor asks for it",
    es: "Tras 21 días de baja o más, si lo pide el médico del trabajo",
    fr: "Après un arrêt de travail d’au moins vingt et un jours, à la demande du médecin du travail",
    it: "Dopo almeno 21 giorni di assenza dal lavoro, se lo chiede il medico del lavoro",
    pl: "Po co najmniej 21 dniach przerwy w pracy, gdy prosi o to lekarz medycyny pracy",
    pt: "Após 21 dias de paragem ou mais, quando o médico do trabalho o pede",
  },
};

const NEW_JOB = {
  de: "Neue Aufgabe, neues Gerät oder neue Technik",
  en: "A new job, new equipment or a new way of working",
  es: "Un puesto nuevo, un equipo nuevo o una forma nueva de trabajar",
  fr: "Un nouveau poste, un nouvel équipement ou une nouvelle technique",
  it: "Una nuova mansione, una nuova attrezzatura o una nuova tecnica",
  pl: "Nowe stanowisko, nowy sprzęt lub nowa technika",
  pt: "Um posto novo, um equipamento novo ou uma técnica nova",
};

const EVERYBODY_AT_WORK: LawGroup = {
  again: [
    { for: GERMANY, from: [cite(GERMANY_PREVENTION, "§ 4 Abs. 1")], kind: "says", months: 12 },
    {
      for: ITALY,
      from: [cite(ITALY_SAFETY_HOURS, "parte III, 1.1")],
      kind: "says",
      months: 60,
      words: SIX_HOURS,
    },
    {
      for: POLAND,
      from: [cite(POLAND_SAFETY, "§ 15 ust. 1"), cite(POLAND_SAFETY, "§ 15 ust. 4")],
      kind: "says",
      months: "inWords",
      words: {
        de: "Mindestens alle 3 Jahre für alle, die mit den Händen arbeiten. Das erste Mal spätestens 12 Monate, nachdem sie dort angefangen haben.",
        en: "At least every 3 years for whoever works with their hands. The first one is within 12 months of starting that work.",
        es: "Al menos cada 3 años para quien trabaja con las manos. La primera, dentro de los 12 meses desde que empieza ese trabajo.",
        fr: "Au moins tous les 3 ans pour qui travaille de ses mains. La première, dans les 12 mois qui suivent la prise de poste.",
        it: "Almeno ogni 3 anni per chi fa un lavoro manuale. La prima entro 12 mesi dall’inizio di quel lavoro.",
        pl: "Co najmniej raz na 3 lata dla osób na stanowiskach robotniczych. Pierwsze w ciągu 12 miesięcy od rozpoczęcia tej pracy.",
        pt: "Pelo menos a cada 3 anos para quem faz trabalho manual. A primeira, nos 12 meses depois de começar esse trabalho.",
      },
    },
    SPAIN_WHEN_NEEDED,
    {
      for: FRANCE,
      from: [cite(FRANCE_SAFETY_WHEN, "R4141-2")],
      kind: "says",
      months: "inWords",
      words: WHEN_NEEDED,
    },
    PORTUGAL_AGAIN,
    {
      from: [cite(SAFETY_DIRECTIVE, "art. 12(1)")],
      kind: "says",
      months: "inWords",
      words: WHEN_NEEDED,
    },
  ],
  first: [
    {
      countedFrom: "firstDay",
      for: FRANCE,
      from: [cite(FRANCE_SAFETY_WHEN, "R4141-2"), cite(FRANCE_SAFETY_ACCIDENTS, "R4141-20")],
      kind: "says",
      limits: [{ days: 0 }],
      words: {
        de: "Was bei einem Unfall zu tun ist: im ersten Monat.",
        en: "What to do in an accident: within the first month.",
        es: "Qué hacer en un accidente: durante el primer mes.",
        fr: "La conduite à tenir en cas d’accident : dans le premier mois.",
        it: "Che cosa fare in caso di incidente: entro il primo mese.",
        pl: "Co robić w razie wypadku: w ciągu pierwszego miesiąca.",
        pt: "O que fazer num acidente: durante o primeiro mês.",
      },
    },
    PORTUGAL_FIRST,
    ITALY_FIRST,
    {
      countedFrom: "firstDay",
      from: [
        cite(SAFETY_DIRECTIVE, "art. 12(1)"),
        cite(SPAIN_SAFETY, "art. 19.1"),
        cite(GERMANY_SAFETY, "§ 12 Abs. 1"),
        cite(POLAND_LABOR_CODE, "art. 237³ § 2"),
      ],
      kind: "says",
      limits: [{ days: 0 }],
    },
  ],
  from: [cite(SAFETY_DIRECTIVE, "art. 12(1)")],
  holds: [NOT_READ],
  id: "everybody",
  isEveryone: true,
  lasts: [
    {
      for: ITALY,
      from: [cite(ITALY_SAFETY_HOURS, "parte II, 2.1")],
      kind: "says",
      minutes: 480,
      round: "first",
      words: {
        de: "12 Stunden bei mittlerem und 16 bei hohem Risiko.",
        en: "12 hours at medium risk, and 16 at high risk.",
        es: "12 horas con riesgo medio y 16 con riesgo alto.",
        fr: "12 heures pour un risque moyen, 16 pour un risque élevé.",
        it: "12 ore con rischio medio, 16 con rischio alto.",
        pl: "12 godzin przy średnim ryzyku, 16 przy wysokim.",
        pt: "12 horas com risco médio, 16 com risco alto.",
      },
    },
    { ...silent(SPAIN_SAFETY), for: SPAIN },
    { ...silent(GERMANY_PREVENTION, GERMANY_SAFETY), for: GERMANY },
    { ...silent(PORTUGAL_SAFETY), for: PORTUGAL },
    NOT_READ,
  ],
  starts: [
    FRANCE_AFTER_ABSENCE,
    { from: [cite(SAFETY_DIRECTIVE, "art. 12(1)")], kind: "says", words: NEW_JOB },
    { from: [cite(SAFETY_DIRECTIVE, "art. 12(1)")], kind: "says", words: NEW_DANGERS },
  ],
  who: EVERYBODY,
};

/** Twice as often as everybody else, in an office too. */
export const GERMANY_UNDER_18: LawGroup = {
  again: [{ from: [cite(GERMANY_YOUNG_PEOPLE, "§ 29 Abs. 2")], kind: "says", months: 6 }],
  first: [
    {
      countedFrom: "firstDay",
      from: [cite(GERMANY_YOUNG_PEOPLE, "§ 29 Abs. 1")],
      kind: "says",
      limits: [{ days: 0 }],
    },
  ],
  from: [cite(GERMANY_YOUNG_PEOPLE, "§ 29 Abs. 1")],
  holds: [silent(GERMANY_YOUNG_PEOPLE)],
  id: "germany-under-18",
  lasts: [silent(GERMANY_YOUNG_PEOPLE)],
  places: GERMANY.places,
  question: {
    de: "Ist jemand unter 18?",
    en: "Is anybody under 18?",
    es: "¿Hay alguien menor de 18?",
    fr: "Quelqu’un a moins de 18 ans ?",
    it: "Qualcuno ha meno di 18 anni?",
    pl: "Czy ktoś ma mniej niż 18 lat?",
    pt: "Alguém tem menos de 18 anos?",
  },
  starts: [
    {
      from: [
        cite(GERMANY_YOUNG_PEOPLE, "§ 29 Abs. 1"),
        cite(GERMANY_YOUNG_PEOPLE, "§ 29 Abs. 1 Satz 2"),
      ],
      kind: "says",
      words: {
        de: "Die Arbeit ändert sich wesentlich, oder sie arbeiten zum ersten Mal an Maschinen oder an etwas Gefährlichem",
        en: "The work changes in an important way, or it’s their first time with machines or anything dangerous",
        es: "El trabajo cambia de forma importante, o es su primera vez con máquinas o con algo peligroso",
        fr: "Le travail change de façon importante, ou c’est leur première fois avec des machines ou quelque chose de dangereux",
        it: "Il lavoro cambia in modo importante, o è la prima volta con macchine o qualcosa di pericoloso",
        pl: "Praca zmienia się w istotny sposób albo to ich pierwszy raz przy maszynach lub czymś niebezpiecznym",
        pt: "O trabalho muda de forma importante, ou é a primeira vez com máquinas ou algo perigoso",
      },
    },
  ],
  who: {
    de: "Jugendliche unter 18",
    en: "People under 18",
    es: "Menores de 18 años",
    fr: "Les moins de 18 ans",
    it: "I minori di 18 anni",
    pl: "Osoby poniżej 18 lat",
    pt: "Menores de 18 anos",
  },
};

const ITALY_SUPERVISORS: LawGroup = {
  again: [
    {
      from: [
        cite(ITALY_SAFETY, "art. 37, comma 7-ter"),
        cite(ITALY_SAFETY_HOURS, "parte III, 1.2"),
        cite(ITALY_SAFETY_HOURS, "parte IV, 3.2"),
      ],
      kind: "says",
      months: 24,
      words: {
        de: "Mindestens 6 Stunden, vor Ort oder live per Video.",
        en: "At least 6 hours, in person or live by video.",
        es: "Al menos 6 horas, presenciales o por vídeo en directo.",
        fr: "Au moins 6 heures, sur place ou en direct par vidéo.",
        it: "Almeno 6 ore, in presenza o in videoconferenza in diretta.",
        pl: "Co najmniej 6 godzin, na miejscu lub na żywo przez wideo.",
        pt: "Pelo menos 6 horas, presenciais ou por vídeo em direto.",
      },
    },
  ],
  first: [NOT_READ],
  from: [cite(ITALY_SAFETY, "art. 37, comma 7")],
  holds: [NOT_READ],
  id: "italy-supervisors",
  lasts: [
    {
      from: [cite(ITALY_SAFETY_HOURS, "parte II, 2.2")],
      kind: "says",
      minutes: 720,
      round: "first",
      words: {
        de: "Nach dem Kurs für alle Beschäftigten.",
        en: "After the course every worker takes.",
        es: "Después del curso de toda la plantilla.",
        fr: "Après la formation de tous les salariés.",
        it: "Dopo il corso per tutti i lavoratori.",
        pl: "Po kursie dla wszystkich pracowników.",
        pt: "Depois do curso de todos os trabalhadores.",
      },
    },
  ],
  leads: true,
  places: ITALY.places,
  starts: [
    { from: [cite(ITALY_SAFETY, "art. 37, comma 7-ter")], kind: "says", words: NEW_DANGERS },
  ],
  who: {
    de: "Wer die Arbeit anderer beaufsichtigt (preposti)",
    en: "Whoever oversees others at work (preposti)",
    es: "Quien supervisa el trabajo de otros (preposti)",
    fr: "Qui encadre le travail des autres (preposti)",
    it: "I preposti, cioè chi sovrintende al lavoro degli altri",
    pl: "Kto nadzoruje pracę innych (preposti)",
    pt: "Quem supervisiona o trabalho dos outros (preposti)",
  },
};

const ITALY_DIRECTORS: LawGroup = {
  again: [
    {
      from: [cite(ITALY_SAFETY_HOURS, "parte III, 1.3 e 1.4")],
      kind: "says",
      months: 60,
      words: {
        de: "Mindestens 6 Stunden.",
        en: "At least 6 hours.",
        es: "Al menos 6 horas.",
        fr: "Au moins 6 heures.",
        it: "Almeno 6 ore.",
        pl: "Co najmniej 6 godzin.",
        pt: "Pelo menos 6 horas.",
      },
    },
  ],
  first: [
    {
      countedFrom: "newRole",
      from: [cite(ITALY_SAFETY_HOURS, "parte VII")],
      kind: "says",
      limits: [],
      words: {
        de: "Der Arbeitgeber: in den 24 Monaten, nachdem die Vereinbarung in Kraft getreten ist.",
        en: "The employer: within the 24 months after the agreement came into force.",
        es: "La persona empleadora: en los 24 meses desde que entró en vigor el acuerdo.",
        fr: "L’employeur : dans les 24 mois après l’entrée en vigueur de l’accord.",
        it: "Il datore di lavoro: entro 24 mesi dall’entrata in vigore dell’accordo.",
        pl: "Pracodawca: w ciągu 24 miesięcy od wejścia w życie porozumienia.",
        pt: "O empregador: nos 24 meses após a entrada em vigor do acordo.",
      },
    },
  ],
  from: [cite(ITALY_SAFETY, "art. 37, comma 7")],
  holds: [NOT_READ],
  id: "italy-directors",
  lasts: [
    {
      from: [cite(ITALY_SAFETY_HOURS, "parte II, 2.3"), cite(ITALY_SAFETY_HOURS, "parte II, 3")],
      kind: "says",
      minutes: 720,
      round: "first",
      words: {
        de: "Der Arbeitgeber selbst: 16 Stunden.",
        en: "The employer: 16 hours.",
        es: "La persona empleadora: 16 horas.",
        fr: "L’employeur : 16 heures.",
        it: "Il datore di lavoro: 16 ore.",
        pl: "Sam pracodawca: 16 godzin.",
        pt: "O próprio empregador: 16 horas.",
      },
    },
  ],
  places: ITALY.places,
  starts: [NOT_READ],
  who: {
    de: "Der Arbeitgeber und die leitenden Angestellten (dirigenti)",
    en: "The employer and its directors (dirigenti)",
    es: "Quien dirige la empresa y sus directivos (dirigenti)",
    fr: "L’employeur et ses cadres dirigeants (dirigenti)",
    it: "Il datore di lavoro e i dirigenti",
    pl: "Pracodawca i kadra kierownicza (dirigenti)",
    pt: "O empregador e os dirigentes (dirigenti)",
  },
};

const POLAND_DANGEROUS: LawGroup = {
  again: [{ from: [cite(POLAND_SAFETY, "§ 15 ust. 1")], kind: "says", months: 12 }],
  first: [
    {
      countedFrom: "newRole",
      from: [cite(POLAND_LABOR_CODE, "art. 237³ § 2")],
      kind: "says",
      limits: [{ days: 0 }],
    },
  ],
  from: [cite(POLAND_SAFETY, "§ 15 ust. 1")],
  holds: [NOT_READ],
  id: "poland-dangerous",
  lasts: [NOT_READ],
  places: POLAND.places,
  starts: [{ from: [cite(POLAND_SAFETY, "§ 11 ust. 3")], kind: "says", words: NEW_JOB }],
  who: {
    de: "Wer besonders gefährliche Arbeiten macht, etwa in der Höhe",
    en: "Whoever does especially dangerous work, such as high up",
    es: "Quien hace trabajos especialmente peligrosos, como en altura",
    fr: "Qui fait des travaux particulièrement dangereux, en hauteur par exemple",
    it: "Chi fa lavori particolarmente pericolosi, per esempio in quota",
    pl: "Kto wykonuje prace szczególnie niebezpieczne, np. na wysokości",
    pt: "Quem faz trabalhos especialmente perigosos, como em altura",
  },
};

const POLAND_TRAINED = {
  holds: [NOT_READ],
  lasts: [NOT_READ],
  starts: [NOT_READ],
} satisfies Partial<LawGroup>;

export const POLAND_LEADERS: LawGroup = {
  ...POLAND_TRAINED,
  again: [{ from: [cite(POLAND_SAFETY, "§ 15 ust. 2")], kind: "says", months: 60 }],
  first: [
    {
      countedFrom: "event",
      from: [cite(POLAND_SAFETY, "§ 15 ust. 4")],
      kind: "says",
      limits: [],
      words: {
        de: "Innerhalb von 6 Monaten, nachdem sie die Aufgabe übernommen haben.",
        en: "Within 6 months of taking on that role.",
        es: "Dentro de los 6 meses desde que asumen ese puesto.",
        fr: "Dans les 6 mois qui suivent la prise de cette fonction.",
        it: "Entro 6 mesi da quando assumono quel ruolo.",
        pl: "W ciągu 6 miesięcy od objęcia tego stanowiska.",
        pt: "Nos 6 meses depois de assumirem essa função.",
      },
    },
  ],
  from: [cite(POLAND_LABOR_CODE, "art. 237³ § 2¹"), cite(POLAND_SAFETY, "§ 15 ust. 2")],
  id: "poland-leaders",
  leads: true,
  places: POLAND.places,
  who: {
    de: "Der Arbeitgeber und alle, die andere leiten",
    en: "The employer and whoever leads others",
    es: "La persona empleadora y quien dirige a otros",
    fr: "L’employeur et qui dirige d’autres personnes",
    it: "Il datore di lavoro e chi dirige altre persone",
    pl: "Pracodawca i osoby kierujące pracownikami",
    pt: "O empregador e quem dirige outras pessoas",
  },
};

const POLAND_OTHERS: LawGroup = {
  ...POLAND_TRAINED,
  again: [{ from: [cite(POLAND_SAFETY, "§ 15 ust. 2")], kind: "says", months: 60 }],
  first: [
    {
      countedFrom: "event",
      from: [cite(POLAND_SAFETY, "§ 15 ust. 4")],
      kind: "says",
      limits: [],
      words: {
        de: "Innerhalb von 12 Monaten, nachdem sie dort angefangen haben.",
        en: "Within 12 months of starting that work.",
        es: "Dentro de los 12 meses desde que empiezan ese trabajo.",
        fr: "Dans les 12 mois qui suivent la prise de poste.",
        it: "Entro 12 mesi dall’inizio di quel lavoro.",
        pl: "W ciągu 12 miesięcy od rozpoczęcia tej pracy.",
        pt: "Nos 12 meses depois de começarem esse trabalho.",
      },
    },
  ],
  from: [cite(POLAND_SAFETY, "§ 15 ust. 2")],
  id: "poland-others",
  places: POLAND.places,
  who: {
    de: "Technisches Personal und andere, die Gefahren ausgesetzt sind, ohne mit den Händen zu arbeiten",
    en: "Engineers and others who face dangers without working with their hands",
    es: "Personal técnico y quien corre riesgos sin hacer trabajo manual",
    fr: "Les techniciens et ceux qui courent un risque sans être ouvriers",
    it: "I tecnici e chi corre rischi senza fare lavoro manuale",
    pl: "Pracownicy inżynieryjno-techniczni i inni narażeni na zagrożenia",
    pt: "Pessoal técnico e quem corre riscos sem fazer trabalho manual",
  },
};

export const JOB_SAFETY_GROUPS: LawGroup[] = [
  EVERYBODY_AT_WORK,
  GERMANY_UNDER_18,
  ITALY_SUPERVISORS,
  ITALY_DIRECTORS,
  POLAND_DANGEROUS,
  POLAND_LEADERS,
  POLAND_OTHERS,
];

/** The guide of Germany’s accident insurers, which says what counts as teaching somebody. */
export const GERMANY_HOW = cite(GERMANY_PREVENTION_GUIDE, "2.3.1");
