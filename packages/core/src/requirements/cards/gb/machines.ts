import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import {
  HSENI_WORK_EQUIPMENT,
  WORK_EQUIPMENT,
  WORK_EQUIPMENT_NORTHERN_IRELAND,
} from "./texts/work";

const regulation = inBoth(WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND);
const READ = [WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND];

const shared = {
  again: [silent(...READ)],
  first: [
    {
      countedFrom: "newRole",
      from: regulation("9(1)"),
      kind: "says",
      limits: [],
      words: {
        en: "Before they use it. The rule says everybody who does has already been trained.",
      },
    },
  ],
  holds: [silent(...READ)],
  lasts: [silent(...READ)],
  reaches: [{ does: ["machines", "tools"] }],
  starts: [silent(...READ)],
} satisfies Partial<LawGroup>;

export const gbMachines: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: regulation("9(1)"),
      id: "use",
      who: { en: "Somebody who knows the equipment" },
      words: { en: "How to use each one, what can go wrong, and what to do so it doesn’t" },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    { ...shared, from: regulation("9(1)"), id: "users", who: { en: "Whoever uses them" } },
    {
      ...shared,
      first: [
        {
          countedFrom: "newRole",
          from: regulation("9(2)"),
          kind: "says",
          limits: [],
          words: {
            en: "Before they supervise it. The rule says everybody who does has already been trained.",
          },
        },
      ],
      from: regulation("9(2)"),
      id: "supervisors",
      who: { en: "Whoever supervises or manages that work" },
    },
  ],
  id: "gb-machines",
  languages: ["en"],
  name: { en: "Machines, tools and ladders" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "machines",
  texts: [...READ, HSENI_WORK_EQUIPMENT, ...SAFETY_COST_TEXTS],
  who: {
    from: [
      ...regulation("9(1)"),
      { article: "Risks from equipment", text: HSENI_WORK_EQUIPMENT.id },
    ],
    words: {
      en: "Every company where somebody works with equipment of any kind. Hammers, knives, ladders and lifting equipment such as a hoist all count. The training only has to be as much as the tool needs.",
    },
  },
});
