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
    chord: "to the chord\nbehind it.",
    coin: "From/a coin",
    ever: "you’ve/ever",
    everything: "Everything",
    exam: "to acing\nyour exam.",
    front: "in front",
    goal: "Say what\nyou want\nto learn.",
    learn: "to learn",
    phone: "of you.",
    plan: "Zoonk builds\nyour plan.",
    price: "to asking\nthe price\nin Spanish.",
    record: "From/a record",
    right: "is right",
    slice: "From/a slice",
    wanted: "wanted",
  },
  pt: {
    address: "zoonk.com",
    anything: "Aprenda/de tudo.",
    ask: "O que você quer aprender?",
    chord: "aos acordes\nda música.",
    coin: "De uma/moeda",
    ever: "o que/você",
    everything: "Tudo",
    exam: "à questão\nda prova.",
    front: "bem/na sua",
    goal: "Diga o que\nvocê quer\naprender.",
    learn: "aprender",
    phone: "frente.",
    plan: "O Zoonk monta\nseu plano.",
    price: "a perguntar\nquanto custa\nem inglês.",
    record: "De um/disco",
    right: "está",
    slice: "De uma/fatia",
    wanted: "sempre/quis",
  },
} as const satisfies Record<Lang, Record<string, string>>;

export type Word = keyof (typeof WORDS)["en"];
