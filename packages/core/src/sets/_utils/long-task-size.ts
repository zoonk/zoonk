import "server-only";
import { type Goal } from "@zoonk/db";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { toListeningExam } from "../../exams/listening/listening-exam";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { readMockSpeakingFormat } from "../../exams/mocks/_utils/mock-speaking-format";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { getFullDayOption } from "../../exams/mocks/mock-day-options";
import { countOptionQuestions } from "../../exams/mocks/mock-option-size";
import { getMockDays } from "../../exams/mocks/mock-plan";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadExamFacts } from "../../sessions/_utils/exam-structure";
import { type BlockCheckpoint } from "../../sessions/block-payload";

type MockIdentity = NonNullable<BlockCheckpoint["mockIdentity"]>;

/** A mock stop is always the exam's whole real paper, on the exam day its turn falls on. */
export async function loadMockPaper({
  goal,
  known,
}: {
  goal: Goal;
  known?: { blueprint?: Promise<LearnerExamBlueprint | null>; picks: ExamPicks };
}): Promise<{ identity: MockIdentity; minutes: number; number: number; questions: number }> {
  const [facts, finished] = await Promise.all([
    loadExamFacts(goal, known),
    countFinishedMocksBefore({ goalId: goal.id }),
  ]);

  const blueprint = facts?.blueprint ?? null;
  const structure = facts ? readMockStructure({ ...facts, includePendingWriting: true }) : null;
  const sections = structure?.mock?.sections ?? [];

  const listening = sections.some(({ kind }) => kind === "listening")
    ? toListeningExam({ ...goal, examBlueprint: blueprint })
    : null;

  const speaking = await readMockSpeakingFormat({ blueprint, goal, structure });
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
