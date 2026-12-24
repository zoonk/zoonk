import { type ClassQuestions, type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type PlanFinding } from "./school-unit-contract";

export type DraftedClass = { models: string[]; plan: SchoolClass; questions: ClassQuestions };

const PLAN_PIECES: ReadonlySet<PlanFinding["piece"]> = new Set(["activity", "plan"]);

/** The plan holds its activity, and the questions are written apart, so each is fixed on its own. */
export function isPlanFinding({ piece }: PlanFinding): boolean {
  return PLAN_PIECES.has(piece);
}
