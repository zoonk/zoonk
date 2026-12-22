import { type Lang } from "../../stage.mts";

/**
 * Every word on the film. Portuguese is written, not translated. A `/` breaks the line on the wide
 * cut only, where the words have a corner beside the circle.
 */
export const WORDS = {
  en: {
    address: "zoonk.com",
    anything: "Learn/anything.",
    ask: "What do you want to learn?",
    cents: "From/a coin",
    chord: "to the chord\nbehind it.",
    coffee: "Everything",
    ever: "you’ve/ever",
    exam: "to acing\nyour exam.",
    front: "in front",
    goal: "Say what\nyou want\nto learn.",
    learn: "to learn",
    phone: "of you.",
    plan: "Zoonk builds\nyour plan.",
    record: "From/a record",
    right: "is right",
    slice: "From/a slice",
    talk: "to talking rent\nin Spanish.",
    wanted: "wanted",
  },
  pt: {
    address: "zoonk.com",
    anything: "Aprenda/de tudo.",
    ask: "O que você quer aprender?",
    cents: "De uma/moeda",
    chord: "ao acorde\nda música.",
    coffee: "Tudo",
    ever: "o que/você",
    exam: "à questão\nda prova.",
    front: "bem/na sua",
    goal: "Diga o que\nvocê quer\naprender.",
    learn: "aprender",
    phone: "frente.",
    plan: "O Zoonk monta\nseu plano.",
    record: "De um/disco",
    right: "está",
    slice: "De uma/fatia",
    talk: "a falar de aluguel\nem inglês.",
    wanted: "sempre/quis",
  },
} as const satisfies Record<Lang, Record<string, string>>;

export type Word = keyof (typeof WORDS)["en"];
