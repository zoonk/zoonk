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
