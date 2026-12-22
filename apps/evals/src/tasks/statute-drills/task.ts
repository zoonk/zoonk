import { type Task } from "@/lib/types";
import {
  type StatuteDrillParams,
  generateStatuteDrills,
} from "@zoonk/ai/tasks/items/statute-drills";
import { STATUTE_DRILLS_CRITERIA } from "./criteria";
import { checkStatuteDrillsOutput } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const statuteDrillsTask: Task<
  StatuteDrillParams,
  Awaited<ReturnType<typeof generateStatuteDrills>>["data"]
> = {
  codeChecks: checkStatuteDrillsOutput,
  criteria: STATUTE_DRILLS_CRITERIA,
  description:
    "Turn statute text into drills on its letter (Cebraspe right/wrong, FGV multiple choice, fill-in-the-blank): code checks (cited articles, gaps that rebuild the text, false statements that differ from it, balance, format mix, count, item checks)",
  generate: generateStatuteDrills,
  id: "statute-drills",
  name: "Statute drills",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner practices law drills",
    reason: "Written once per law and shared, so the right law outweighs cost",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  requiresAnswerKeyCheck: true,
  testCases: TEST_CASES,
};
