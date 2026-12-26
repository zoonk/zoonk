import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_FIRST_AID } from "./texts/osha";

const source = [{ article: "(b)", text: OSHA_FIRST_AID.id }];

export const usFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: source,
      id: "course",
      who: { en: "A first aid instructor", es: "Un instructor de primeros auxilios" },
      words: {
        en: "First aid, for one person or more",
        es: "Primeros auxilios, para una persona o más",
      },
    },
    {
      by: "company",
      from: source,
      id: "supplies",
      todo: { en: "Keep first aid supplies at hand", es: "Tener a mano un botiquín" },
      words: { en: "First aid supplies within reach", es: "Un botiquín al alcance" },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "silent", read: [OSHA_FIRST_AID.id] }],
      first: [{ kind: "notRead" }],
      from: source,
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ is: { helpNearby: false } }],
      starts: [{ kind: "notRead" }],
      who: { en: "At least one person", es: "Al menos una persona" },
    },
  ],
  id: "us-first-aid",
  languages: ["es"],
  name: { en: "First aid", es: "Primeros auxilios" },
  online: [{ kind: "notRead" }],
  places: [{ country: "US" }],
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "firstAid",
  texts: [OSHA_FIRST_AID],
  who: {
    from: source,
    words: {
      en: "Every workplace with no clinic or hospital near it. The rule doesn’t say how near.",
      es: "Todo lugar de trabajo sin una clínica u hospital cerca. La norma no dice qué tan cerca.",
    },
  },
});
