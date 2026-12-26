import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { FRANCE_FAIR_HIRING } from "./texts";

const source = [{ article: "L1131-2", text: FRANCE_FAIR_HIRING.id }];

export const frFairHiring: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: { en: "Hiring without discrimination", fr: "Recruter sans discriminer" },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [{ from: source, kind: "says", months: 60 }],
      first: [NOT_READ],
      from: source,
      holds: [NOT_READ],
      id: "them",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: { en: "Whoever recruits", fr: "Les personnes qui recrutent" },
    },
  ],
  id: "fr-fair-hiring",
  languages: ["fr"],
  name: { en: "Hiring without discrimination", fr: "Recruter sans discriminer" },
  online: [NOT_READ],
  places: [{ country: "FR" }],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "fairHiring",
  texts: [FRANCE_FAIR_HIRING],
  who: {
    from: source,
    line: [
      {
        words: {
          en: "From 300 people, and recruiting companies of any size",
          fr: "À partir de 300 personnes, et les cabinets de recrutement de toute taille",
        },
      },
    ],
    words: {
      en: "Companies in France with 300 people or more, and recruiting companies of any size.",
      fr: "Les entreprises de 300 salariés ou plus, et les entreprises de recrutement, quelle que soit leur taille.",
    },
  },
});
