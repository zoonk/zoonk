import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { OSHA_FIRST_AID } from "./new-texts";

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
  id: "us-first-aid",
  languages: ["es"],
  name: { en: "First aid", es: "Primeros auxilios" },
  places: [{ country: "US" }],
  subject: "firstAid",
  texts: [OSHA_FIRST_AID],
  when: { words: { en: "The rule gives no interval.", es: "La norma no dice cada cuánto." } },
  who: {
    conditions: [{ company: "farFromHospital" }],
    from: source,
    people: { en: "At least one person", es: "Al menos una persona" },
    words: {
      en: "Every workplace with no clinic or hospital near it. The rule doesn’t say how near.",
      es: "Todo lugar de trabajo sin una clínica u hospital cerca. La norma no dice qué tan cerca.",
    },
  },
});
