import { type Requirement } from "../../requirement-contract";

type Words = Requirement["name"];

/** The languages a card for the whole Union is written in, beside English. */
export const UNION_LANGUAGES: Requirement["languages"] = ["de", "es", "fr", "it", "pl", "pt"];

export const EVERYBODY: Words = {
  de: "Alle",
  en: "Everybody",
  es: "Todo el mundo",
  fr: "Tout le monde",
  it: "Tutti",
  pl: "Wszyscy",
  pt: "Todas as pessoas",
};

export const WHO_KNOWS_THE_WORK: Words = {
  de: "Jemand, der die Arbeit kennt",
  en: "Somebody who knows the work",
  es: "Alguien que conoce el trabajo",
  fr: "Une personne qui connaît le travail",
  it: "Chi conosce il lavoro",
  pl: "Osoba, która zna tę pracę",
  pt: "Alguém que conhece o trabalho",
};

export const WHEN_NEEDED: Words = {
  de: "Wenn es nötig ist. Das Gesetz nennt keine Zahl.",
  en: "When it’s needed. The law gives no number.",
  es: "Cuando haga falta. La ley no da un número.",
  fr: "Quand c’est nécessaire. La loi ne donne pas de chiffre.",
  it: "Quando serve. La legge non dà un numero.",
  pl: "Gdy jest to potrzebne. Przepisy nie podają liczby.",
  pt: "Quando for preciso. A lei não dá um número.",
};

export const REGULARLY: Words = {
  de: "Regelmäßig. Das Gesetz nennt keine Zahl.",
  en: "Regularly. The law gives no number.",
  es: "Con regularidad. La ley no da un número.",
  fr: "Régulièrement. La loi ne donne pas de chiffre.",
  it: "Regolarmente. La legge non dà un numero.",
  pl: "Regularnie. Przepisy nie podają liczby.",
  pt: "Com regularidade. A lei não dá um número.",
};

export const NEW_DANGERS: Words = {
  de: "Neue oder andere Gefahren",
  en: "New or different dangers",
  es: "Hay peligros nuevos o distintos",
  fr: "Des dangers nouveaux ou différents",
  it: "Pericoli nuovi o diversi",
  pl: "Nowe lub inne zagrożenia",
  pt: "Perigos novos ou diferentes",
};
