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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ from: source, kind: "says", months: 60 }],
      first: [{ kind: "notRead" }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ count: { min: 300, of: "company" } }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever recruits", fr: "Les personnes qui recrutent" },
    },
  ],
  id: "fr-fair-hiring",
  languages: ["fr"],
  name: { en: "Hiring without discrimination", fr: "Recruter sans discriminer" },
  online: [{ kind: "notRead" }],
  places: [{ country: "FR" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "fairHiring",
  texts: [LAW],
  who: {
    from: source,
    words: {
      en: "Companies in France with 300 people or more, and recruiting companies of any size.",
      fr: "Les entreprises de 300 salariés ou plus, et les entreprises de recrutement, quelle que soit leur taille.",
    },
  },
});
