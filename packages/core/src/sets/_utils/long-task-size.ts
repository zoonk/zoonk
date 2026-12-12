import "server-only";
import { type Goal } from "@zoonk/db";
import { loadListeningExam } from "../../exams/listening/listening-exam";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { getFullDayOption } from "../../exams/mocks/mock-day-options";
import { countOptionQuestions } from "../../exams/mocks/mock-option-size";
import { getMockDays } from "../../exams/mocks/mock-plan";
import { findExamSpeakingSetup } from "../../language/exam-speaking/_utils/exam-speaking-setup";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { type BlockCheckpoint } from "../../sessions/block-payload";

type MockIdentity = NonNullable<BlockCheckpoint["mockIdentity"]>;

/** A mock stop is always the exam's whole real paper, on the exam day its turn falls on. */
export async function loadMockPaper({
  goal,
}: {
  goal: Goal;
}): Promise<{ identity: MockIdentity; minutes: number; number: number; questions: number }> {
  const [structure, finished] = await Promise.all([
    loadExamStructure(goal, { includePendingWriting: true }),
    countFinishedMocksBefore({ goalId: goal.id }),
  ]);

  const sections = structure?.mock?.sections ?? [];

  const [listening, speaking] = await Promise.all([
    sections.some(({ kind }) => kind === "listening") ? loadListeningExam(goal.id) : null,
    sections.some(({ kind }) => kind === "speaking")
      ? findExamSpeakingSetup({ goalId: goal.id, userId: goal.userId })
      : null,
  ]);

  const days = getMockDays(structure);

  const paper = getFullDayOption({
    day: days[finished % days.length] ?? null,
    listening: new Set(listening?.parts.map((part) => part.sectionName)),
    pace: null,
    speaking: speaking !== null,
    structure,
    subjects: [],
    typed: [],
    unpicked: [],
  });

  return {
    identity: { day: paper.day, fullLength: true },
    minutes: paper.minutes,
    number: finished + 1,
    questions: countOptionQuestions(paper),
  };
}
