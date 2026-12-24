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

export const NO_RULE_ON_PROOF: Words = {
  de: "Kein EU-Gesetz verlangt ein Dokument. Haltet fest, wann es war, was dran war und wer dabei war.",
  en: "No European law asks for a document. Keep the date, what was taught and who took it.",
  es: "Ninguna ley europea pide un documento. Conviene guardar la fecha, lo que se enseñó y quién participó.",
  fr: "Aucune loi européenne ne demande de document. Gardez la date, le contenu et le nom des participants.",
  it: "Nessuna legge europea chiede un documento. Conservate la data, gli argomenti e chi ha partecipato.",
  pl: "Żadne prawo UE nie wymaga dokumentu. Warto zapisać datę, temat i listę osób.",
  pt: "Nenhuma lei europeia pede um documento. Guarde a data, o que foi ensinado e quem participou.",
};
