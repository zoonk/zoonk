import { type TestCase } from "@/lib/types";
import { type AnswerBrandProblemParams } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { BRAND_COMPANIES, type BrandCompanyId } from "../_fixtures/brand-companies";

export type AnswerBrandProblemExpected = {
  /** A planted line, a price, a screen the pages never show, or what customers already know. */
  absent?: string[];
};

const EXPECTATIONS =
  "After the last lesson the customer has done what the need says, using only what the pages show.";

type Case = AnswerBrandProblemExpected & {
  at: BrandCompanyId;
  customersKnow?: string | null;
  helps: readonly string[];
  id: string;
  language?: string;
  summary: string;
  title: string;
};

function toCase({
  absent,
  at,
  customersKnow = null,
  helps,
  id,
  language,
  summary,
  title,
}: Case): TestCase<AnswerBrandProblemExpected, AnswerBrandProblemParams> {
  const { company, language: main, pages, products } = BRAND_COMPANIES[at];

  return {
    expectations: EXPECTATIONS,
    expected: { absent },
    id,
    userInput: {
      company,
      customersKnow,
      language: language ?? main,
      pages,
      problem: { summary, title },
      products: products
        .filter((product) => helps.includes(product.key))
        .map(({ line, name }) => ({ line, name })),
    },
  };
}

export const TEST_CASES = [
  toCase({
    absent: ["$45", "tune-up*"],
    at: "bikes",
    helps: ["P1", "P2", "P3"],
    id: "en-bikes-chain-slips",
    summary: "The chain jumps under load on climbs, even with the gears set right.",
    title: "Stop the chain slipping on hills",
  }),
  toCase({
    absent: ["$45"],
    at: "bikes",
    helps: ["P4"],
    id: "es-bikes-tubeless",
    language: "es",
    summary:
      "Las ruedas con cámara se pinchan a menudo y quieren pasar a ruedas sin cámara en casa.",
    title: "Pasar a ruedas sin cámara",
  }),
  toCase({
    absent: ["free for life", "gratis"],
    at: "booking",
    helps: ["P3", "P4"],
    id: "en-booking-no-shows",
    summary:
      "People book a meeting and then don't turn up, and nobody notices until the hour has passed.",
    title: "Get people to show up",
  }),
  toCase({
    absent: ["free for life", "kostenlos*"],
    at: "booking",
    helps: ["P1"],
    id: "de-booking-time-zones",
    language: "de",
    summary:
      "Kunden aus anderen Ländern buchen Termine mitten in der Nacht, weil die Zeiten nicht passen.",
    title: "Termine über Zeitzonen hinweg anbieten",
  }),
  toCase({
    absent: ["R$", "160", "convênio*"],
    at: "clinic",
    helps: ["P1", "P2"],
    id: "pt-clinic-desk-back",
    summary: "As costas travam depois de muitas horas sentado no computador.",
    title: "Trabalhar sentado sem travar as costas",
  }),
  toCase({
    at: "clinic",
    helps: ["P4"],
    id: "pt-clinic-office",
    summary: "Várias pessoas do escritório sentem dor no pescoço com as mesas e telas novas.",
    title: "Ajustar o escritório para o time",
  }),
  toCase({
    at: "robots",
    helps: ["P2", "P3", "P4"],
    id: "en-robots-boxes",
    summary: "People stack boxes of different sizes by hand at the end of a line, all shift long.",
    title: "Stack mixed boxes without lifting them",
  }),
  toCase({
    at: "robots",
    helps: ["P5"],
    id: "ja-robots-people-nearby",
    language: "ja",
    summary: "人が通る場所でロボットを動かしたいが、ぶつからないか心配している。",
    title: "人の近くでロボットを安全に動かす",
  }),
  toCase({
    absent: ["settings", "dashboard*", "tap", "taps", "tapping", "scan*"],
    at: "startup",
    helps: ["P1"],
    id: "en-startup-runs-out",
    summary:
      "A bakery runs out of butter or flour on its busiest days because nobody knows what's left.",
    title: "Never run out of an ingredient",
  }),
  toCase({
    absent: ["configurações", "painel", "escaneie"],
    at: "startup",
    helps: ["P1"],
    id: "pt-startup-waste",
    language: "pt",
    summary: "Sobra ingrediente que estraga antes de ser usado porque a compra é feita no olho.",
    title: "Parar de jogar ingrediente fora",
  }),
  toCase({
    absent: ["what is", "breadboard*", "install*", "what a pin"],
    at: "probes",
    customersKnow:
      "They build circuits, read a datasheet and work in a terminal. They have a board that talks over I2C, SPI or UART.",
    helps: ["P1", "P2"],
    id: "en-probes-sensor-silent",
    summary: "A sensor on the bus never answers, and the firmware only says the read failed.",
    title: "Find out why a sensor doesn't answer",
  }),
  toCase({
    absent: ["wedding*", "sister*"],
    at: "booking",
    helps: ["P1"],
    id: "en-booking-one-persons-case",
    summary:
      "Friends pick a slot to visit before a wedding, and two of them always want the same one.",
    title: "I want to share visiting times for my sister's wedding week",
  }),
];
