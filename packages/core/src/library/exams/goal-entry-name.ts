import "server-only";
import { isSamePick } from "../../exams/choices/exam-choices";
import { loadExamPicks } from "../../exams/choices/load-exam-choices";
import { listExamEntries } from "./exam-entries";
import { type LearnerExamBlueprint } from "./words/learner-exam";

/** Which of its exam's jobs, phases or papers a goal is for, as the exam's page names it; null for an exam that is one. */
export async function loadGoalEntryName({
  goalId,
  reading,
}: {
  goalId: string;
  reading: LearnerExamBlueprint;
}): Promise<string | null> {
  if (reading.role) {
    return reading.role;
  }

  const entries = listExamEntries({ name: reading.name, readings: [reading] }).filter(
    ({ pick }) => pick !== null,
  );

  if (entries.length === 0) {
    return null;
  }

  const { examChoices } = await loadExamPicks(goalId);

  const taken = entries.find(({ pick }) =>
    examChoices.some((choice) => pick && isSamePick(choice, pick)),
  );

  return taken?.name ?? null;
}
