import "server-only";
import { type Goal } from "@zoonk/db";
import { loadExamNoticeFacts } from "../../exams/_utils/exam-notice-facts";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type PlanOperation } from "../plan-contract";

export type PlanChangeCaution = { area: string; kind: "leavesOutExamSubject"; questions: number };

/** What leaving an exam subject out costs: the questions the exam asks on it. */
export async function findChangeCautions({
  goal,
  operations,
}: {
  goal: Parameters<typeof loadExamNoticeFacts>[0];
  operations: readonly PlanOperation[];
}): Promise<PlanChangeCaution[]> {
  const areas = operations.flatMap((operation) =>
    operation.kind === "skipAreas" ? operation.areas : [],
  );

  if (areas.length === 0) {
    return [];
  }

  const facts = await loadExamNoticeFacts(goal);
  const subjects = facts?.subjects ?? [];
  const matches = matchAreasToSubjects({ areas, subjects });

  return areas.flatMap((area) => {
    const index = matches.get(area);
    const questions = index === undefined ? null : subjects[index]?.questions;

    return questions ? [{ area, kind: "leavesOutExamSubject" as const, questions }] : [];
  });
}
