import "server-only";
import { type Goal } from "@zoonk/db";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { toListeningExam } from "../../exams/listening/listening-exam";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { readMockSpeakingFormat } from "../../exams/mocks/_utils/mock-speaking-format";
import { mockPaperKey, readMockSupplyRequest } from "../../exams/mocks/_utils/mock-supply-request";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { getFullDayOption, isWrittenDay } from "../../exams/mocks/mock-day-options";
import { getMockDays } from "../../exams/mocks/mock-plan";
import { getDayWrittenParts } from "../../exams/mocks/written-parts";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadExamFacts } from "../../sessions/_utils/exam-structure";
import { cutSet, withoutCut } from "./cut-set";
import { NO_MOCK_DAYS } from "./due-long-task";
import { type SetFacts } from "./set-facts";

export function canDeferMock(facts: SetFacts): boolean {
  const { longTask, items, prerequisites } = facts;

  if (
    !longTask?.mocksAllowed ||
    (longTask.daysToExam !== null && longTask.daysToExam <= NO_MOCK_DAYS + 1)
  ) {
    return false;
  }

  const next = cutSet({ items, prerequisites });

  return (
    next.status === "cut" &&
    cutSet({ items: withoutCut({ cut: next.cut, items }), prerequisites }).status !== "noLessons"
  );
}

export function deferredDay({ facts, number }: { facts: SetFacts; number: number }) {
  const moved = facts.settings.deferredMock;
  return moved?.afterSet === number ? moved.day : undefined;
}

/** A mock stop is always the exam's whole real paper, on the exam day its turn falls on. */
export async function loadMockPaper({
  day,
  goal,
  known,
}: {
  day?: number | null;
  goal: Goal;
  known?: { blueprint: Promise<LearnerExamBlueprint | null>; picks: ExamPicks };
}) {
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
    day: day !== undefined && days.includes(day) ? day : (days[finished % days.length] ?? null),
    listening: new Set(listening?.parts.map((part) => part.sectionName)),
    pace: null,
    speaking: speaking !== null,
    structure,
    subjects: [],
    typed: [],
    unpicked: [],
  });

  const { shape, papers } = readMockSupplyRequest(goal.requestedMock);
  const key = mockPaperKey(paper);
  const written = isWrittenDay(paper);

  const tasks =
    paper.written.length > 0
      ? getDayWrittenParts({ day: paper.day, structure })
          .filter((part) =>
            paper.sections?.some(
              (section) =>
                section.kind === "written" &&
                section.name === part.name &&
                section.questions !== null,
            ),
          )
          .flatMap((part) => part.tasks)
          .map(({ count, description }) => (count > 1 ? `${count} × ${description}` : description))
      : [];

  return {
    identity: { day: paper.day, fullLength: true as const },
    minutes: paper.minutes,
    number: finished + 1,
    questions: paper.questions,
    requested: shape !== null && mockPaperKey(shape) === key && papers.includes(key),
    summary: tasks.join(FACT_SEPARATOR) || null,
    title: written ? paper.written.join(FACT_SEPARATOR) : null,
  };
}
