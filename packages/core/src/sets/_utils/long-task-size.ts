import "server-only";
import { type Goal } from "@zoonk/db";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { countPlannedQuestions, getMockDays, outlineMock } from "../../exams/mocks/mock-plan";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { type BlockCheckpoint } from "../../sessions/block-payload";

type MockIdentity = NonNullable<BlockCheckpoint["mockIdentity"]>;

/** A mock stop is always the exam's whole real paper, on the exam day its turn falls on. */
export async function loadMockPaper({
  goal,
}: {
  goal: Goal;
}): Promise<{ identity: MockIdentity; minutes: number; number: number; questions: number }> {
  const structure = await loadExamStructure(goal);
  const finished = await countFinishedMocksBefore({ goalId: goal.id });
  const days = getMockDays(structure);
  const identity = { day: days[finished % days.length] ?? null, fullLength: true };

  const outline = outlineMock({ ...identity, structure });

  return {
    identity: { day: outline.day, fullLength: true },
    minutes: outline.minutes,
    number: finished + 1,
    questions: countPlannedQuestions(outline),
  };
}
