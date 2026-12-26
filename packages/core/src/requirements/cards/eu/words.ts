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

export const LAW_SETS_NO_HOURS: Words = {
  de: "Das Gesetz legt keine Stundenzahl fest.",
  en: "The law sets no hours.",
  es: "La ley no fija horas.",
  fr: "La loi ne fixe pas de durée.",
  it: "La legge non fissa un numero di ore.",
  pl: "Prawo nie określa liczby godzin.",
  pt: "A lei não define horas.",
};

export const NO_RULE_ON_FORMAT: Words = {
  de: "Ja. Kein EU-Gesetz schreibt eine Form vor.",
  en: "Yes. No European law asks for a format.",
  es: "Sí. Ninguna ley europea pide un formato.",
  fr: "Oui. Aucune loi européenne n’impose de format.",
  it: "Sì. Nessuna legge europea chiede un formato.",
  pl: "Tak. Żadne prawo UE nie narzuca formy.",
  pt: "Sim. Nenhuma lei europeia pede um formato.",
};

export const NO_RULE_ON_HOURS: Words = {
  de: "Kein EU-Gesetz legt eine Stundenzahl fest.",
  en: "No European law sets hours.",
  es: "Ninguna ley europea fija horas.",
  fr: "Aucune loi européenne ne fixe de durée.",
  it: "Nessuna legge europea fissa un numero di ore.",
  pl: "Żadne prawo UE nie określa liczby godzin.",
  pt: "Nenhuma lei europeia define horas.",
};
