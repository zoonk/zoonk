import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { LIFTING_DIRECTIVE } from "./new-texts";
import { UNION_LANGUAGES } from "./words";

export const euLifting: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "article 6(1)", text: LIFTING_DIRECTIVE.id }],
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
      from: [{ article: "article 6(2)", text: LIFTING_DIRECTIVE.id }],
      id: "practice",
      who: {
        de: "Jemand, der die Arbeit kennt",
        en: "Somebody who knows the work",
        es: "Alguien que conoce el trabajo",
        fr: "Une personne qui connaît le travail",
        it: "Chi conosce il lavoro",
        pl: "Osoba, która zna tę pracę",
        pt: "Alguém que conhece o trabalho",
      },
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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [LIFTING_DIRECTIVE.id] }],
      first: [{ kind: "notRead" }],
      from: [{ article: "article 6(1)", text: LIFTING_DIRECTIVE.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["lifting", "warehouse"] }],
      starts: [{ kind: "notRead" }],
      who: {
        de: "Alle, die schwere Lasten bewegen",
        en: "Whoever moves heavy loads by hand",
        es: "Quien mueve cargas pesadas a mano",
        fr: "Quiconque déplace des charges lourdes à la main",
        it: "Chi sposta carichi pesanti a mano",
        pl: "Osoby ręcznie przenoszące ciężary",
        pt: "Quem move cargas pesadas à mão",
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
  online: [{ kind: "notRead" }],
  places: [{ country: "EU" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "lifting",
  texts: [LIFTING_DIRECTIVE],
  who: {
    from: [{ article: "article 6(1)", text: LIFTING_DIRECTIVE.id }],
    words: {
      de: "Jeder Betrieb, in dem jemand von Hand hebt, trägt, schiebt oder zieht und sich dabei den Rücken verletzen kann.",
      en: "Every company where somebody lifts, carries, pushes or pulls by hand and could hurt their back.",
      es: "Toda empresa donde alguien levanta, carga, empuja o tira a mano y puede lastimarse la espalda.",
      fr: "Toute entreprise où quelqu’un soulève, porte, pousse ou tire à la main et risque de se blesser au dos.",
      it: "Ogni azienda dove qualcuno solleva, trasporta, spinge o tira a mano e può farsi male alla schiena.",
      pl: "Każda firma, w której ktoś ręcznie podnosi, nosi, pcha lub ciągnie i może uszkodzić kręgosłup.",
      pt: "Todas as empresas onde alguém levanta, carrega, empurra ou puxa à mão e pode magoar as costas.",
    },
  },
});
