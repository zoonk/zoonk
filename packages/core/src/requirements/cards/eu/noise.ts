import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_NOISE, GERMANY_SAFETY } from "../de/safety-texts";
import { SPAIN_FINES, SPAIN_NOISE, SPAIN_SAFETY, SPAIN_VIBRATION } from "../es/safety-texts";
import { FRANCE_NOISE, FRANCE_VIBRATION } from "../fr/danger-texts";
import { FRANCE_FINES, FRANCE_SAFETY_WHEN } from "../fr/safety-texts";
import { describeLaw } from "../law-without-course";
import { PORTUGAL_NOISE } from "../pt/safety-texts";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_NOISE, ITALY_SAFETY, ITALY_VIBRATION } from "./italy-texts";
import { GERMANY, PORTUGAL, SPAIN } from "./places";
import { POLAND_LABOR_CODE, POLAND_SAFETY } from "./poland-texts";
import { AS_EVERY_JOB, SAFETY_COST, SPAIN_WHEN_NEEDED, cite } from "./safety-claims";
import { NOISE_DIRECTIVE, VIBRATION_DIRECTIVE } from "./safety-texts";
import { REGULARLY, UNION_LANGUAGES } from "./words";

const LOUD = { groups: ["noise"] };
const SHAKEN = { groups: ["vibration"] };

const GERMANY_AGAIN = {
  for: GERMANY,
  from: [cite(GERMANY_NOISE, "§ 11 Abs. 1")],
  kind: "says",
  months: "inWords",
  words: REGULARLY,
} satisfies LawGroup["again"][number];

const GERMANY_FIRST = {
  countedFrom: "newRole",
  for: GERMANY,
  from: [cite(GERMANY_NOISE, "§ 11 Abs. 1")],
  kind: "says",
  limits: [{ days: 0 }],
} satisfies LawGroup["first"][number];

const GERMANY_STARTS = {
  for: GERMANY,
  from: [cite(GERMANY_NOISE, "§ 11 Abs. 1")],
  kind: "says",
  words: {
    de: "Die belastende Arbeit ändert sich wesentlich",
    en: "The noisy or shaking work changes in an important way",
    es: "El trabajo con ruido o vibraciones cambia de forma importante",
    fr: "Le travail bruyant ou vibrant change de façon importante",
    it: "Il lavoro rumoroso o con vibrazioni cambia in modo importante",
    pl: "Praca w hałasie lub drganiach istotnie się zmienia",
    pt: "O trabalho com ruído ou vibrações muda de forma importante",
  },
} satisfies LawGroup["starts"][number];

export const euNoise: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      for: LOUD,
      from: [
        cite(NOISE_DIRECTIVE, "article 8"),
        cite(SPAIN_NOISE, "art. 9"),
        cite(GERMANY_NOISE, "§ 11 Abs. 1"),
        cite(FRANCE_NOISE, "R4436-1"),
        cite(ITALY_NOISE, "art. 195"),
        cite(PORTUGAL_NOISE, "artigo 9.º"),
      ],
      id: "noise",
      words: {
        de: "Was Lärm mit dem Gehör macht, wie laut es hier ist, Gehörschutz richtig tragen und erste Anzeichen melden",
        en: "What noise does to hearing, how loud it is here, wearing hearing protection right and speaking up at the first signs",
        es: "Qué hace el ruido al oído, cuánto hay aquí, llevar bien la protección y avisar de los primeros síntomas",
        fr: "Ce que le bruit fait à l’ouïe, son niveau ici, bien porter les protections et signaler les premiers signes",
        it: "Che cosa fa il rumore all’udito, quanto ce n’è qui, portare bene le protezioni e segnalare i primi segni",
        pl: "Jak hałas niszczy słuch, jak głośno jest tutaj, prawidłowe noszenie ochrony i zgłaszanie pierwszych objawów",
        pt: "O que o ruído faz à audição, quanto há aqui, usar bem a proteção e avisar dos primeiros sinais",
      },
    },
    {
      by: "lesson",
      for: SHAKEN,
      from: [
        cite(VIBRATION_DIRECTIVE, "article 6"),
        cite(SPAIN_VIBRATION, "art. 6"),
        cite(GERMANY_NOISE, "§ 11 Abs. 1"),
        cite(FRANCE_VIBRATION, "R4447-1"),
        cite(ITALY_VIBRATION, "art. 184"),
      ],
      id: "vibration",
      words: {
        de: "Was Vibrationen mit Händen und Rücken machen, wie man sie verringert, und erste Anzeichen melden",
        en: "What shaking does to hands and backs, how to have less of it, and speaking up at the first signs",
        es: "Qué hacen las vibraciones a las manos y la espalda, cómo reducirlas y avisar de los primeros síntomas",
        fr: "Ce que les vibrations font aux mains et au dos, comment les réduire, et signaler les premiers signes",
        it: "Che cosa fanno le vibrazioni a mani e schiena, come ridurle e segnalare i primi segni",
        pl: "Jak drgania szkodzą dłoniom i plecom, jak je ograniczyć i zgłaszanie pierwszych objawów",
        pt: "O que as vibrações fazem às mãos e às costas, como as reduzir e avisar dos primeiros sinais",
      },
    },
    {
      by: "person",
      for: GERMANY,
      from: [cite(GERMANY_NOISE, "§ 11 Abs. 3")],
      id: "germany-health",
      who: {
        de: "Wer die Unterweisung hält, wenn nötig mit dem Betriebsarzt",
        en: "Whoever gives the talk, with the company doctor where it’s needed",
        es: "Quien da la instrucción, con el médico de empresa si hace falta",
        fr: "La personne qui donne l’instruction, avec le médecin du travail si besoin",
        it: "Chi tiene l’istruzione, con il medico aziendale se serve",
        pl: "Osoba prowadząca instruktaż, w razie potrzeby z lekarzem zakładowym",
        pt: "Quem dá a instrução, com o médico do trabalho se for preciso",
      },
      words: {
        de: "Eine allgemeine arbeitsmedizinische Beratung",
        en: "General advice on health at work",
        es: "Consejos generales de salud laboral",
        fr: "Un conseil général de santé au travail",
        it: "Una consulenza generale di medicina del lavoro",
        pl: "Ogólna porada z medycyny pracy",
        pt: "Um conselho geral de saúde no trabalho",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [
    {
      for: GERMANY,
      from: [cite(GERMANY_NOISE, "§ 16 Abs. 1 Nr. 11"), cite(GERMANY_SAFETY, "§ 25 Abs. 2")],
      kind: "says",
      words: {
        de: "Bis zu 5.000 € Bußgeld.",
        en: "A fine of up to €5,000.",
        es: "Multa de hasta 5.000 €.",
        fr: "Jusqu’à 5 000 € d’amende.",
        it: "Multa fino a 5.000 €.",
        pl: "Grzywna do 5000 €.",
        pt: "Multa até 5000 €.",
      },
    },
    ...SAFETY_COST,
  ],
  groups: [
    {
      again: [
        GERMANY_AGAIN,
        SPAIN_WHEN_NEEDED,
        {
          for: PORTUGAL,
          from: [cite(PORTUGAL_NOISE, "artigo 9.º, n.º 2")],
          kind: "says",
          months: "inWords",
          words: REGULARLY,
        },
        NOT_READ,
      ],
      first: [
        GERMANY_FIRST,
        ...AS_EVERY_JOB,
        { ...silent(PORTUGAL_NOISE), for: PORTUGAL },
        NOT_READ,
      ],
      from: [cite(NOISE_DIRECTIVE, "article 8"), cite(NOISE_DIRECTIVE, "article 3(1)(c)")],
      holds: [NOT_READ],
      id: "noise",
      lasts: [
        { ...silent(SPAIN_NOISE), for: SPAIN },
        { ...silent(GERMANY_NOISE), for: GERMANY },
        { ...silent(PORTUGAL_NOISE), for: PORTUGAL },
        NOT_READ,
      ],
      reaches: [{ does: ["loudNoise"] }],
      starts: [GERMANY_STARTS, NOT_READ],
      who: {
        de: "Wer im Lärm arbeitet, ab durchschnittlich 80 Dezibel am Tag",
        en: "Whoever works in noise, from a daily level of 80 decibels",
        es: "Quien trabaja con ruido, desde un nivel diario de 80 decibelios",
        fr: "Qui travaille dans le bruit, dès un niveau quotidien de 80 décibels",
        it: "Chi lavora nel rumore, da un livello giornaliero di 80 decibel",
        pl: "Osoby pracujące w hałasie, od dziennego poziomu 80 decybeli",
        pt: "Quem trabalha com ruído, a partir de um nível diário de 80 decibéis",
      },
    },
    {
      again: [GERMANY_AGAIN, SPAIN_WHEN_NEEDED, NOT_READ],
      first: [GERMANY_FIRST, ...AS_EVERY_JOB, NOT_READ],
      from: [cite(VIBRATION_DIRECTIVE, "article 6")],
      holds: [NOT_READ],
      id: "vibration",
      lasts: [
        { ...silent(SPAIN_VIBRATION), for: SPAIN },
        { ...silent(GERMANY_NOISE), for: GERMANY },
        NOT_READ,
      ],
      reaches: [{ does: ["vibration"] }],
      starts: [GERMANY_STARTS, NOT_READ],
      who: {
        de: "Wer mit rüttelnden Werkzeugen oder auf rüttelnden Fahrzeugen arbeitet",
        en: "Whoever works with tools or on vehicles that shake them",
        es: "Quien trabaja con herramientas o vehículos que vibran",
        fr: "Qui travaille avec des outils ou sur des engins qui vibrent",
        it: "Chi lavora con attrezzi o mezzi che vibrano",
        pl: "Osoby pracujące z drgającymi narzędziami lub na drgających pojazdach",
        pt: "Quem trabalha com ferramentas ou veículos que vibram",
      },
    },
  ],
  id: "eu-noise",
  languages: UNION_LANGUAGES,
  name: {
    de: "Lärm und Vibrationen",
    en: "Noise and vibration",
    es: "Ruido y vibraciones",
    fr: "Bruit et vibrations",
    it: "Rumore e vibrazioni",
    pl: "Hałas i drgania",
    pt: "Ruído e vibrações",
  },
  online: [
    { ...silent(SPAIN_NOISE, SPAIN_VIBRATION), for: SPAIN },
    { ...silent(GERMANY_NOISE), for: GERMANY },
    NOT_READ,
  ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [NOT_READ],
    keeps: [{ ...silent(SPAIN_NOISE, SPAIN_VIBRATION), for: SPAIN }, NOT_READ],
  },
  subject: "noise",
  texts: [
    SPAIN_NOISE,
    SPAIN_VIBRATION,
    GERMANY_NOISE,
    FRANCE_NOISE,
    FRANCE_VIBRATION,
    ITALY_NOISE,
    ITALY_VIBRATION,
    PORTUGAL_NOISE,
    NOISE_DIRECTIVE,
    VIBRATION_DIRECTIVE,
    SPAIN_SAFETY,
    FRANCE_SAFETY_WHEN,
    ITALY_SAFETY,
    POLAND_SAFETY,
    GERMANY_SAFETY,
    SPAIN_FINES,
    FRANCE_FINES,
    POLAND_LABOR_CODE,
  ],
  who: {
    from: [cite(NOISE_DIRECTIVE, "article 8"), cite(VIBRATION_DIRECTIVE, "article 6")],
    words: {
      de: "Jeder Betrieb, in dem es an einem Arbeitstag laut ist oder jemand mit rüttelnden Geräten arbeitet, auch Bars mit Musik. Ob die Werte erreicht sind, sagt eine Messung oder Fachleute.",
      en: "Every company where a working day is loud, or somebody works with things that shake, bars with music too. A measurement, or somebody who knows, says whether the levels are reached.",
      es: "Toda empresa donde la jornada es ruidosa o alguien trabaja con cosas que vibran, también los bares con música. Una medición, o alguien que sepa, dice si se llega a los niveles.",
      fr: "Toute entreprise où la journée est bruyante, ou où quelqu’un travaille avec des engins qui vibrent, y compris les bars avec musique. Une mesure, ou un spécialiste, dit si les niveaux sont atteints.",
      it: "Ogni azienda dove la giornata è rumorosa o qualcuno lavora con cose che vibrano, anche i bar con musica. Una misurazione, o un esperto, dice se si raggiungono i livelli.",
      pl: "Każda firma, w której dzień pracy jest głośny lub ktoś pracuje z czymś, co drga, także bary z muzyką. Pomiar albo specjalista powie, czy poziomy są osiągnięte.",
      pt: "Todas as empresas onde o dia de trabalho é ruidoso ou alguém trabalha com coisas que vibram, também bares com música. Uma medição, ou um especialista, diz se os níveis são atingidos.",
    },
  },
});
