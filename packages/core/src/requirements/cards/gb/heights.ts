import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { HEIGHTS, HEIGHTS_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbHeights: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "5", text: HEIGHTS.id },
        { article: "5", text: HEIGHTS_NORTHERN_IRELAND.id },
      ],
      id: "work",
      who: { en: "Somebody who knows the work" },
      words: { en: "Working up high without falling, and using the ladder, platform or harness" },
    },
  ],
  id: "gb-heights",
  languages: ["en"],
  name: { en: "Working up high" },

  places: UNITED_KINGDOM,

  subject: "heights",
  texts: [HEIGHTS, HEIGHTS_NORTHERN_IRELAND],

  when: {
    words: {
      en: "Before working there without somebody watching. The regulations give no interval.",
    },
  },
  who: {
    conditions: [{ work: ["heights"] }],
    from: [
      { article: "5", text: HEIGHTS.id },
      { article: "5", text: HEIGHTS_NORTHERN_IRELAND.id },
    ],
    people: { en: "Whoever works, plans or supervises there" },
    words: {
      en: "Every company where somebody could fall and get hurt, from a ladder too. The regulations say each person has to know how to do it, or be watched by somebody who does while they learn.",
    },
  },
});
