import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbMachines: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "9(1) and (2)", text: WORK_EQUIPMENT.id },
        { article: "Training", text: WORK_EQUIPMENT_NORTHERN_IRELAND.id },
      ],
      id: "use",
      who: { en: "Somebody who knows the work" },
      words: { en: "Using them safely, and what can go wrong" },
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
        { article: "9(1) and (2)", text: WORK_EQUIPMENT.id },
        { article: "Training", text: WORK_EQUIPMENT_NORTHERN_IRELAND.id },
      ],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["machines"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever uses them, and whoever supervises" },
    },
  ],
  id: "gb-machines",
  languages: ["en"],
  name: { en: "Machines and tools" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: { keepFor: [{ kind: "notRead" }], keeps: [{ kind: "notRead" }] },
  subject: "machines",
  texts: [WORK_EQUIPMENT, WORK_EQUIPMENT_NORTHERN_IRELAND],
  who: {
    from: [
      { article: "9(1) and (2)", text: WORK_EQUIPMENT.id },
      { article: "Training", text: WORK_EQUIPMENT_NORTHERN_IRELAND.id },
    ],
    words: { en: "Every company where somebody uses a machine or a tool for work." },
  },
});
