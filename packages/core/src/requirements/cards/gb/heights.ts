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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [
        {
          countedFrom: "newRole",
          from: [
            { article: "5", text: HEIGHTS.id },
            { article: "5", text: HEIGHTS_NORTHERN_IRELAND.id },
          ],
          kind: "says",
          limits: [],
          words: { en: "Before working there without somebody watching." },
        },
      ],
      from: [
        { article: "5", text: HEIGHTS.id },
        { article: "5", text: HEIGHTS_NORTHERN_IRELAND.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["couldFall"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever works, plans or supervises there" },
    },
  ],
  id: "gb-heights",
  languages: ["en"],
  name: { en: "Working up high" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "heights",
  texts: [HEIGHTS, HEIGHTS_NORTHERN_IRELAND],
  who: {
    from: [
      { article: "5", text: HEIGHTS.id },
      { article: "5", text: HEIGHTS_NORTHERN_IRELAND.id },
    ],
    words: {
      en: "Every company where somebody could fall and get hurt, from a ladder too. The regulations say each person has to know how to do it, or be watched by somebody who does while they learn.",
    },
  },
});
