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
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [{ kind: "notRead" }],
      from: [
        { article: "9(1)", text: PROTECTIVE_EQUIPMENT.id },
        { article: "Training", text: PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["protectiveEquipment"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever wears it" },
    },
  ],
  id: "gb-protective-equipment",
  languages: ["en"],
  name: { en: "Protective equipment" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "protectiveEquipment",
  texts: [PROTECTIVE_EQUIPMENT, PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND],
  who: {
    from: [
      { article: "9(1)", text: PROTECTIVE_EQUIPMENT.id },
      { article: "Training", text: PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND.id },
    ],
    words: {
      en: "Every company where the work calls for gloves, goggles, a helmet, a mask or other protection.",
    },
  },
});
