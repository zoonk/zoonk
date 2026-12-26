import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";

const LAW: LawWithoutCourse["texts"][number] = {
  id: "code-du-travail-l1131-2",
  name: "Code du travail L1131-2",
  readOn: "2026-12-26",
  title: "Code du travail, article L1131-2",
  url: "https://code.travail.gouv.fr/code-du-travail/l1131-2",
};

const source = [{ article: "L1131-2", text: LAW.id }];

export const frFairHiring: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: { en: "Hiring without discrimination", fr: "Recruter sans discriminer" },
    },
  ],
  id: "fr-fair-hiring",
  languages: ["fr"],
  name: { en: "Hiring without discrimination", fr: "Recruter sans discriminer" },
  places: [{ country: "FR" }],
  subject: "fairHiring",
  texts: [LAW],
  when: {
    again: [{ from: source, months: 60 }],
    words: { en: "At least every 5 years.", fr: "Au moins tous les 5 ans." },
  },
  who: {
    conditions: [{ people: { at: "company", min: 300 } }],
    from: source,
    people: { en: "Whoever recruits", fr: "Les personnes qui recrutent" },
    words: {
      en: "Companies in France with 300 people or more, and recruiting companies of any size.",
      fr: "Les entreprises de 300 salariés ou plus, et les entreprises de recrutement, quelle que soit leur taille.",
    },
  },
});
