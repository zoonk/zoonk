import {
  type AtHome,
  type ClassQuestions,
  type SchoolClass,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { type PlanFinding } from "./school-unit-contract";

export type DraftedClass = {
  atHome: AtHome;
  models: string[];
  plan: SchoolClass;
  questions: ClassQuestions;
};

const PLAN_PIECES: ReadonlySet<PlanFinding["piece"]> = new Set(["activity", "home", "plan"]);

/** The plan holds its activity and what goes home, and the questions are written apart, so each is fixed on its own. */
export function isPlanFinding({ piece }: PlanFinding): boolean {
  return PLAN_PIECES.has(piece);
}

/** What goes home never keeps a class from its teacher: without it, the family just sees nothing to do. */
export function stopsClass({ piece, stops }: PlanFinding): boolean {
  return stops && piece !== "home";
}
