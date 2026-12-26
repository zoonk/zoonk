import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { ELECTRICITY, ELECTRICITY_NORTHERN_IRELAND } from "./texts/dangerous-work";

const READ = [ELECTRICITY, ELECTRICITY_NORTHERN_IRELAND];
const RULE = inBoth(ELECTRICITY, ELECTRICITY_NORTHERN_IRELAND)("16");

export const gbElectricity: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: RULE,
      id: "work",
      who: { en: "Somebody who knows electrical work" },
      words: {
        en: "Doing that work without getting hurt, or doing it watched by somebody who knows how",
      },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [
        {
          countedFrom: "newRole",
          from: RULE,
          kind: "says",
          limits: [],
          words: { en: "Before doing it with nobody watching." },
        },
      ],
      from: RULE,
      holds: [silent(...READ)],
      id: "electrical-work",
      lasts: [silent(...READ)],
      reaches: [{ does: ["electricity"] }],
      starts: [silent(...READ)],
      who: { en: "Whoever does work that’s only safe with electrical knowledge" },
    },
  ],
  id: "gb-electricity",
  languages: ["en"],
  name: { en: "Electrical work" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "electricity",
  texts: [...READ, ...SAFETY_COST_TEXTS],
  who: {
    from: RULE,
    words: {
      en: "Every company where somebody does work that’s only safe with electrical knowledge. The regulations don’t name a course: each person has to know enough not to get hurt, or be supervised.",
    },
  },
});
