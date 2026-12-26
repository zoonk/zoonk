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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [{ kind: "notRead" }],
      from: [
        { article: "12(1) to (3)", text: COSHH.id },
        { article: "12(1) to (3)", text: COSHH_NORTHERN_IRELAND.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["chemicals", "cleansBuildings"] }],
      starts: [
        {
          from: [
            { article: "12(1) to (3)", text: COSHH.id },
            { article: "12(1) to (3)", text: COSHH_NORTHERN_IRELAND.id },
          ],
          kind: "says",
          words: { en: "The work or the products change" },
        },
      ],
      who: { en: "Whoever works with chemicals" },
    },
  ],
  id: "gb-chemicals",
  languages: ["en"],
  name: { en: "Chemicals at work (COSHH)" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "chemicals",
  texts: [COSHH, COSHH_NORTHERN_IRELAND],
  who: {
    from: [
      { article: "12(1) to (3)", text: COSHH.id },
      { article: "12(1) to (3)", text: COSHH_NORTHERN_IRELAND.id },
    ],
    words: {
      en: "Every company where somebody works with something bad for their health. Strong cleaners, paint, glue, hair products and dust can be among them.",
    },
  },
});
