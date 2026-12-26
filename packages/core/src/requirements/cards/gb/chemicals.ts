import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { COSHH, COSHH_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "12(1) to (3)", text: COSHH.id },
        { article: "12(1) to (3)", text: COSHH_NORTHERN_IRELAND.id },
      ],
      id: "dangers",
      words: {
        en: "What’s in the products people use, what it does to them, and how to stay safe",
      },
    },
  ],
  id: "gb-chemicals",
  languages: ["en"],
  name: { en: "Chemicals at work (COSHH)" },

  places: UNITED_KINGDOM,

  subject: "chemicals",
  texts: [COSHH, COSHH_NORTHERN_IRELAND],

  when: {
    words: {
      en: "Kept up to date when the work or the products change. The regulations give no interval.",
    },
  },
  who: {
    conditions: [{ work: ["chemicals", "cleaning"] }],
    from: [
      { article: "12(1) to (3)", text: COSHH.id },
      { article: "12(1) to (3)", text: COSHH_NORTHERN_IRELAND.id },
    ],
    people: { en: "Whoever works with chemicals" },
    words: {
      en: "Every company where somebody works with something bad for their health. Strong cleaners, paint, glue, hair products and dust can be among them.",
    },
  },
});
