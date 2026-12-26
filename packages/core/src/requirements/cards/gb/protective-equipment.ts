import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { GREAT_BRITAIN, UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import {
  HSE_PROTECTIVE_EQUIPMENT,
  PROTECTIVE_EQUIPMENT,
  PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND,
} from "./texts/work";

const regulation = inBoth(PROTECTIVE_EQUIPMENT, PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND);
const READ = [PROTECTIVE_EQUIPMENT, PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND];

export const gbProtectiveEquipment: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: regulation("9(1)"),
      id: "wearing",
      who: { en: "Somebody who knows the work" },
      words: { en: "What it protects from, how to wear it, and how to look after it" },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    {
      again: [
        {
          for: { places: GREAT_BRITAIN },
          from: [{ article: "9(3)", text: PROTECTIVE_EQUIPMENT.id }],
          kind: "says",
          months: "companySets",
          words: { en: "Where it helps, show people how to wear it again from time to time." },
        },
        silent(PROTECTIVE_EQUIPMENT_NORTHERN_IRELAND),
      ],
      first: [
        {
          countedFrom: "newRole",
          from: regulation("9(1)"),
          kind: "says",
          limits: [],
          words: { en: "With the equipment: whoever has to give it has to teach it too." },
        },
      ],
      from: regulation("9(1)"),
      holds: [silent(...READ)],
      id: "wearers",
      lasts: [silent(...READ)],
      starts: [silent(...READ)],
      who: { en: "Whoever wears it" },
    },
  ],
  id: "gb-protective-equipment",
  languages: ["en"],
  name: { en: "Protective equipment" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "protectiveEquipment",
  texts: [...READ, HSE_PROTECTIVE_EQUIPMENT, ...SAFETY_COST_TEXTS],
  who: {
    alsoIn: [
      {
        places: [
          { country: "GB", region: "ENG" },
          { country: "GB", region: "SCT" },
          { country: "GB", region: "WLS" },
        ],
        words: {
          en: "In England, Scotland and Wales that covers casual workers who have to do the work themselves.",
        },
      },
    ],
    from: [
      ...regulation("9(1)"),
      { article: "3(3)", text: PROTECTIVE_EQUIPMENT.id },
      { article: "Duties unchanged but extended", text: HSE_PROTECTIVE_EQUIPMENT.id },
      { article: "General duties of limb (b) workers", text: HSE_PROTECTIVE_EQUIPMENT.id },
    ],
    words: {
      en: "Every company where the work calls for gloves, goggles, a helmet, a mask or other protection. Protection from chemicals, noise and asbestos has rules of its own.",
    },
  },
  work: ["protectiveEquipment"],
});
