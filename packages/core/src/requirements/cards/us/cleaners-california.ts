import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_CLEANERS } from "./new-texts";
import { CALIFORNIA } from "./places";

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
  id: "us-cleaners-california",
  languages: ["es"],
  name: {
    en: "Harassment: cleaning companies, California",
    es: "Acoso: empresas de limpieza, California",
  },
  online: { from: [source("(a)")], words: { en: "No. It’s in person.", es: "No. Es presencial." } },
  places: [CALIFORNIA],
  subject: "cleanersHarassment",
  texts: [CA_CLEANERS],
  when: {
    again: [{ from: [source("(a)")], months: 24 }],
    words: { en: "Every 2 years.", es: "Cada 2 años." },
  },
  who: {
    conditions: [{ work: ["cleaning"] }],
    from: [source("(a)")],
    people: { en: "Cleaners and their supervisors", es: "Quien limpia y quien supervisa" },
    words: {
      en: "Companies whose people clean other companies’ buildings.",
      es: "Empresas cuyo personal limpia los edificios de otras.",
    },
  },
});
