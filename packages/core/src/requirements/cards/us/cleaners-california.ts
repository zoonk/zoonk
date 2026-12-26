import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CALIFORNIA } from "./places";
import { CA_CLEANERS } from "./texts/california-work";

const source = (article: string) => ({ article, text: CA_CLEANERS.id });

export const usCleanersCalifornia: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [source("(a), (d) and (e)")],
      id: "course",
      who: {
        en: "A trainer from an organization on the state’s list, for whoever doesn’t supervise",
        es: "Alguien de una organización de la lista del estado, para quien no supervisa",
      },
      words: {
        en: "Preventing sexual violence and harassment, with the state’s own material",
        es: "Prevenir la violencia y el acoso sexual, con el material del estado",
      },
    },
    {
      by: "company",
      from: [source("(e)(4)")],
      id: "form",
      todo: { en: "Sign the state’s form", es: "Firmar el formulario del estado" },
      words: {
        en: "The state’s form, signed, saying the training happened and was paid for",
        es: "El formulario del estado, firmado, que dice que la capacitación se dio y se pagó",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: [source("(a)")], kind: "says", months: 24 }],
      first: [{ kind: "notRead" }],
      from: [source("(a)")],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["cleansBuildings"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Cleaners and their supervisors", es: "Quien limpia y quien supervisa" },
    },
  ],
  id: "us-cleaners-california",
  languages: ["es"],
  name: {
    en: "Harassment: cleaning companies, California",
    es: "Acoso: empresas de limpieza, California",
  },
  online: [
    {
      from: [source("(a)")],
      kind: "says",
      words: { en: "No. It’s in person.", es: "No. Es presencial." },
    },
  ],
  places: [CALIFORNIA],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "cleanersHarassment",
  texts: [CA_CLEANERS],
  who: {
    from: [source("(a)")],
    words: {
      en: "Companies whose people clean other companies’ buildings.",
      es: "Empresas cuyo personal limpia los edificios de otras.",
    },
  },
});
