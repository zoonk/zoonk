import { type LawWithoutCourse } from "../../requirement-contract";
import { GERMANY_LIFTING, GERMANY_PREVENTION, GERMANY_SAFETY } from "../de/safety-texts";
import { SPAIN_FINES, SPAIN_LIFTING, SPAIN_SAFETY } from "../es/safety-texts";
import { FRANCE_LIFTING } from "../fr/danger-texts";
import { FRANCE_FINES, FRANCE_SAFETY_WHEN } from "../fr/safety-texts";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { ITALY_LIFTING, ITALY_SAFETY } from "./italy-texts";
import { FRANCE, GERMANY, ITALY, POLAND, SPAIN } from "./places";
import { POLAND_LABOR_CODE, POLAND_LIFTING, POLAND_SAFETY } from "./poland-texts";
import { AS_EVERY_JOB, SAFETY_COST, SPAIN_WHEN_NEEDED, cite } from "./safety-claims";
import { LIFTING_DIRECTIVE } from "./safety-texts";
import { UNION_LANGUAGES, WHO_KNOWS_THE_WORK } from "./words";

export const euLifting: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        cite(LIFTING_DIRECTIVE, "article 6(1)"),
        cite(SPAIN_LIFTING, "art. 4"),
        cite(ITALY_LIFTING, "art. 169"),
      ],
      id: "load",
      words: {
        de: "Wie schwer eine Last ist, und wo ihr Schwerpunkt liegt",
        en: "How heavy a load is, and which side weighs most",
        es: "Cuánto pesa una carga, y qué lado pesa más",
        fr: "Le poids d’une charge, et son côté le plus lourd",
        it: "Quanto pesa un carico, e qual è il lato più pesante",
        pl: "Ile waży ładunek i która strona jest cięższa",
        pt: "Quanto pesa uma carga, e qual é o lado mais pesado",
      },
    },
    {
      by: "person",
      from: [
        cite(LIFTING_DIRECTIVE, "article 6(2)"),
        cite(SPAIN_LIFTING, "art. 4"),
        cite(GERMANY_LIFTING, "§ 4"),
        cite(FRANCE_LIFTING, "R4541-8"),
        cite(ITALY_LIFTING, "art. 169"),
        cite(POLAND_LIFTING, "§ 5 ust. 1"),
      ],
      id: "practice",
      who: WHO_KNOWS_THE_WORK,
      words: {
        de: "Richtig heben, tragen und absetzen",
        en: "Lifting, carrying and putting down the right way",
        es: "Levantar, cargar y dejar de la forma correcta",
        fr: "Soulever, porter et poser correctement",
        it: "Sollevare, trasportare e posare nel modo giusto",
        pl: "Prawidłowe podnoszenie, noszenie i odkładanie",
        pt: "Levantar, carregar e pousar da forma certa",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [
        { for: GERMANY, from: [cite(GERMANY_PREVENTION, "§ 4 Abs. 1")], kind: "says", months: 12 },
        SPAIN_WHEN_NEEDED,
        NOT_READ,
      ],
      first: [
        {
          countedFrom: "newRole",
          for: GERMANY,
          from: [cite(GERMANY_SAFETY, "§ 12 Abs. 1")],
          kind: "says",
          limits: [{ days: 0 }],
        },
        {
          countedFrom: "newRole",
          for: POLAND,
          from: [cite(POLAND_LIFTING, "§ 5 ust. 1")],
          kind: "says",
          limits: [{ days: 0 }],
        },
        ...AS_EVERY_JOB,
        NOT_READ,
      ],
      from: [cite(LIFTING_DIRECTIVE, "article 2"), cite(LIFTING_DIRECTIVE, "article 6(2)")],
      holds: [NOT_READ],
      id: "them",
      lasts: [
        { ...silent(SPAIN_LIFTING), for: SPAIN },
        { ...silent(GERMANY_LIFTING), for: GERMANY },
        NOT_READ,
      ],
      starts: [NOT_READ],
      who: {
        de: "Wer von Hand Lasten bewegt, die schaden können: schwere, sperrige oder immer wieder",
        en: "Whoever moves loads by hand that could hurt them: heavy, awkward, or again and again",
        es: "Quien mueve a mano cargas que pueden hacerle daño: pesadas, incómodas o una y otra vez",
        fr: "Qui déplace à la main des charges qui peuvent blesser : lourdes, encombrantes ou sans arrêt",
        it: "Chi sposta a mano carichi che possono far male: pesanti, scomodi o di continuo",
        pl: "Osoby ręcznie przenoszące ładunki, które mogą zaszkodzić: ciężkie, nieporęczne lub ciągle",
        pt: "Quem move à mão cargas que podem magoar: pesadas, incómodas ou vezes sem conta",
      },
    },
  ],
  id: "eu-lifting",
  languages: UNION_LANGUAGES,
  name: {
    de: "Schwer heben und tragen",
    en: "Lifting and carrying",
    es: "Levantar y cargar peso",
    fr: "Porter et soulever",
    it: "Sollevare e trasportare carichi",
    pl: "Podnoszenie i przenoszenie ciężarów",
    pt: "Levantar e carregar pesos",
  },
  online: [
    {
      for: FRANCE,
      from: [cite(FRANCE_LIFTING, "R4541-8")],
      kind: "says",
      words: {
        de: "Nur zum Teil. Das Gesetz will vor allem Praxis.",
        en: "Only in part. The law wants mostly practice.",
        es: "Solo en parte. La ley pide sobre todo práctica.",
        fr: "En partie seulement. La loi veut une formation essentiellement pratique.",
        it: "Solo in parte. La legge vuole soprattutto pratica.",
        pl: "Tylko częściowo. Ustawa wymaga głównie praktyki.",
        pt: "Só em parte. A lei pede sobretudo prática.",
      },
    },
    {
      for: ITALY,
      from: [cite(ITALY_LIFTING, "art. 169"), cite(ITALY_SAFETY, "art. 37, comma 5")],
      kind: "says",
      words: {
        de: "Nur zum Teil. Das Üben findet am Arbeitsplatz statt, mit einer erfahrenen Person.",
        en: "Only in part. Practice is at the workplace, with somebody experienced.",
        es: "Solo en parte. La práctica es en el lugar de trabajo, con una persona experta.",
        fr: "En partie seulement. La pratique se fait sur le lieu de travail, avec une personne expérimentée.",
        it: "Solo in parte. L’addestramento si fa sul luogo di lavoro, con una persona esperta.",
        pl: "Tylko częściowo. Ćwiczenia odbywają się w miejscu pracy, z doświadczoną osobą.",
        pt: "Só em parte. A prática é no local de trabalho, com uma pessoa experiente.",
      },
    },
    {
      for: SPAIN,
      from: [cite(SPAIN_SAFETY, "art. 19.1")],
      kind: "says",
      words: {
        de: "Nur zum Teil. Das Gesetz will Theorie und Praxis.",
        en: "Only in part. The law wants theory and practice.",
        es: "Solo en parte. La ley pide teoría y práctica.",
        fr: "En partie seulement. La loi veut de la théorie et de la pratique.",
        it: "Solo in parte. La legge vuole teoria e pratica.",
        pl: "Tylko częściowo. Ustawa wymaga teorii i praktyki.",
        pt: "Só em parte. A lei pede teoria e prática.",
      },
    },
    NOT_READ,
  ],
  places: [{ country: "EU" }],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: ["date", "personName"],
        for: ITALY,
        from: [cite(ITALY_SAFETY, "art. 37, comma 5")],
        kind: "says",
        words: {
          de: "Die Übung in einem eigenen Verzeichnis, auch digital.",
          en: "The practice, in a register of its own, digital or not.",
          es: "La práctica, en un registro propio, también digital.",
          fr: "La pratique, dans un registre à part, numérique ou non.",
          it: "L’addestramento, in un apposito registro, anche informatizzato.",
          pl: "Ćwiczenia w osobnym rejestrze, także elektronicznym.",
          pt: "A prática, num registo próprio, também digital.",
        },
      },
      {
        fields: [],
        for: GERMANY,
        from: [cite(GERMANY_PREVENTION, "§ 4 Abs. 1")],
        kind: "says",
        words: {
          de: "Jede Unterweisung wird dokumentiert.",
          en: "Every talk goes on record.",
          es: "Cada instrucción queda por escrito.",
          fr: "Chaque instruction est consignée.",
          it: "Ogni istruzione va documentata.",
          pl: "Każdy instruktaż trzeba udokumentować.",
          pt: "Cada instrução fica registada.",
        },
      },
      { ...silent(SPAIN_LIFTING), for: SPAIN },
      NOT_READ,
    ],
  },
  subject: "lifting",
  texts: [
    SPAIN_LIFTING,
    GERMANY_LIFTING,
    FRANCE_LIFTING,
    ITALY_LIFTING,
    POLAND_LIFTING,
    LIFTING_DIRECTIVE,
    SPAIN_SAFETY,
    GERMANY_PREVENTION,
    GERMANY_SAFETY,
    FRANCE_SAFETY_WHEN,
    ITALY_SAFETY,
    POLAND_SAFETY,
    SPAIN_FINES,
    FRANCE_FINES,
    POLAND_LABOR_CODE,
  ],
  who: {
    alsoIn: [
      {
        places: [{ country: "PT" }],
        words: {
          de: "Für Portugal haben wir nur gelesen, was die EU verlangt.",
          en: "For Portugal we read only what the European Union asks.",
          es: "De Portugal solo leímos lo que pide la Unión Europea.",
          fr: "Pour le Portugal, nous n’avons lu que ce que demande l’Union européenne.",
          it: "Per il Portogallo abbiamo letto solo ciò che chiede l’Unione europea.",
          pl: "W przypadku Portugalii przeczytaliśmy tylko wymagania Unii Europejskiej.",
          pt: "Para Portugal, só lemos o que pede a União Europeia.",
        },
      },
    ],
    from: [cite(LIFTING_DIRECTIVE, "article 2"), cite(LIFTING_DIRECTIVE, "article 6(2)")],
    words: {
      de: "Jede Firma, in der jemand von Hand hebt, trägt, schiebt oder zieht und sich dabei verletzen kann, vor allem am Rücken.",
      en: "Every company where somebody lifts, carries, pushes or pulls by hand and could get hurt, their back above all.",
      es: "Toda empresa donde alguien levanta, lleva, empuja o tira a mano y puede hacerse daño, sobre todo en la espalda.",
      fr: "Toute entreprise où quelqu’un soulève, porte, pousse ou tire à la main et peut se blesser, surtout au dos.",
      it: "Ogni azienda dove qualcuno solleva, porta, spinge o tira a mano e può farsi male, soprattutto alla schiena.",
      pl: "Każda firma, w której ktoś ręcznie podnosi, nosi, pcha lub ciągnie i może sobie zaszkodzić, przede wszystkim w plecy.",
      pt: "Todas as empresas onde alguém levanta, carrega, empurra ou puxa à mão e se pode magoar, sobretudo nas costas.",
    },
  },
  work: ["lifting"],
});
