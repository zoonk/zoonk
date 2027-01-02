import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA } from "./places";
import { CA_FIRST_AID } from "./texts/california-work";
import { OSHA_FIRST_AID } from "./texts/osha";

export const usFirstAid: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [{ article: "(b)", text: OSHA_FIRST_AID.id }],
      id: "course",
      who: { en: "A first aid instructor", es: "Un instructor de primeros auxilios" },
      words: {
        en: "First aid, for one person or more",
        es: "Primeros auxilios, para una persona o más",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [{ article: "(b)", text: CA_FIRST_AID.id }],
      id: "california",
      who: { en: "A first aid instructor", es: "Un instructor de primeros auxilios" },
      words: {
        en: "A course as good as the Red Cross’s",
        es: "Un curso tan bueno como el de la Cruz Roja",
      },
    },
    {
      by: "company",
      from: [{ article: "(b)", text: OSHA_FIRST_AID.id }],
      id: "supplies",
      todo: { en: "Keep first aid supplies at hand", es: "Tener a mano un botiquín" },
      words: { en: "First aid supplies within reach", es: "Un botiquín al alcance" },
    },
  ],
  asksMore: silent(OSHA_FIRST_AID),
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(OSHA_FIRST_AID)],
      first: [silent(OSHA_FIRST_AID)],
      from: [{ article: "(b)", text: OSHA_FIRST_AID.id }],
      holds: [NOT_READ],
      id: "first-aiders",
      lasts: [silent(OSHA_FIRST_AID)],
      starts: [silent(OSHA_FIRST_AID)],
      who: { en: "At least one person", es: "Al menos una persona" },
    },
  ],
  id: "us-first-aid",
  languages: ["es"],
  name: { en: "First aid", es: "Primeros auxilios" },
  online: [silent(OSHA_FIRST_AID)],
  places: [{ country: "US" }],
  proof: { keepFor: [silent(OSHA_FIRST_AID)], keeps: [silent(OSHA_FIRST_AID)] },
  subject: "firstAid",
  texts: [OSHA_FIRST_AID, CA_FIRST_AID],
  who: {
    from: [{ article: "(b)", text: OSHA_FIRST_AID.id }],
    leavesOut: [
      {
        from: [{ article: "(b)", text: OSHA_FIRST_AID.id }],
        words: {
          en: "Places with an infirmary, a clinic or a hospital close by that treats everybody who gets hurt there",
          es: "Lugares con una enfermería, una clínica o un hospital cerca que atiende a toda persona que se lastima allí",
        },
      },
    ],
    line: [
      {
        words: {
          en: "At least one person, unless a clinic or a hospital close by treats everybody hurt there",
          es: "Al menos una persona, salvo que una clínica o un hospital cercano atienda a todos los que se lastiman ahí",
        },
      },
    ],
    words: {
      en: "Every workplace, unless an infirmary, a clinic or a hospital close by treats everybody who gets hurt there. The rule doesn’t say how close.",
      es: "Todo lugar de trabajo, salvo si una enfermería, una clínica o un hospital cercano atiende a toda persona que se lastima allí. La norma no dice qué tan cerca.",
    },
  },
});
