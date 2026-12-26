import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { PROTECTIVE_EQUIPMENT, PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbProtectiveEquipment: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "9(1)", text: PROTECTIVE_EQUIPMENT.id },
        { article: "Training", text: PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND.id },
      ],
      id: "wearing",
      who: { en: "Somebody who knows the work" },
      words: { en: "What it protects from, how to wear it, and how to look after it" },
    },
  ],
  id: "gb-protective-equipment",
  languages: ["en"],
  name: { en: "Protective equipment" },

  places: UNITED_KINGDOM,

  subject: "protectiveEquipment",
  texts: [PROTECTIVE_EQUIPMENT, PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND],

  when: { words: { en: "The regulations give no interval." } },
  who: {
    conditions: [{ work: ["protectiveEquipment"] }],
    from: [
      { article: "9(1)", text: PROTECTIVE_EQUIPMENT.id },
      { article: "Training", text: PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND.id },
    ],
    people: { en: "Whoever wears it" },
    words: {
      en: "Every company where the work calls for gloves, goggles, a helmet, a mask or other protection.",
    },
  },
});
