import "server-only";
import { type Goal } from "@zoonk/db";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { loadWeeklyOutline } from "../../exams/mocks/_utils/plan-weekly-mock";
import { countPlannedQuestions, getMockDays } from "../../exams/mocks/mock-plan";
import { type MockIdentity } from "../../plans/planner/mock-identity";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";

/** A mock stop is always the exam's whole real paper, on the exam day its turn falls on. */
export async function loadMockPaper({
  goal,
  today,
}: {
  goal: Goal;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
}): Promise<{ identity: MockIdentity; minutes: number; number: number; questions: number }> {
  const structure = await loadExamStructure(goal);
  const finished = await countFinishedMocksBefore({ goalId: goal.id });
  const days = getMockDays(structure);
  const identity = { day: days[finished % days.length] ?? null, fullLength: true };

  const { outline } = await loadWeeklyOutline({
    goal,
    identity,
    structure,
    today,
    userId: goal.userId,
  });

  return {
    identity: { day: outline.day, fullLength: true },
    minutes: outline.minutes,
    number: finished + 1,
    questions: countPlannedQuestions(outline),
  };
}
