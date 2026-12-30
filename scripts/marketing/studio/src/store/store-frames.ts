export type StoreFrame =
  | "duel"
  | "earth"
  | "exam"
  | "examPlan"
  | "feedback"
  | "intro"
  | "languagePlan"
  | "lesson"
  | "mock"
  | "motion"
  | "plan"
  | "progress"
  | "reply"
  | "result"
  | "retry"
  | "review"
  | "search"
  | "speaking"
  | "tutor"
  | "work";

export const STORE_MARKETS = {
  apple: [
    "en-US",
    "en-GB",
    "de-DE",
    "es-ES",
    "es-MX",
    "fr-FR",
    "fr-CA",
    "it",
    "ja",
    "ko",
    "pl",
    "pt-BR",
    "pt-PT",
    "tr",
  ],
  play: [
    "en-US",
    "de-DE",
    "es-ES",
    "es-419",
    "fr-FR",
    "fr-CA",
    "it-IT",
    "ja-JP",
    "ko-KR",
    "pl-PL",
    "pt-BR",
    "pt-PT",
    "tr-TR",
  ],
} as const;
export type StoreMarket = (typeof STORE_MARKETS)[keyof typeof STORE_MARKETS][number];
