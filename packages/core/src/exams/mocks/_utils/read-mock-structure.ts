import "server-only";
import { type Goal } from "@zoonk/db";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { getGoalDayMinutes } from "../../../sessions/_utils/day-minutes";
import { type ExamPicks, readExamPicks, toChosenStructure } from "../../choices/exam-choices";
import { formatExamName } from "../../exam-name";
import { getMockSizeSource } from "../mock-size-source";
import { toMockStructure } from "../mock-structure";
import { type UnpickedChoice, listUnpickedChoices } from "../mock-unpicked";
import { type MockSizeSource } from "../mock-view-contract";

const UNSTATED_SIZE: MockSizeSource = {
  formats: null,
  material: false,
  pastEdition: null,
  questions: "unstated",
  subjects: null,
  time: "unstated",
};

export function readMockStructure({
  blueprint,
  dayMinutes,
  includePendingWriting,
  picks,
}: {
  blueprint: LearnerExamBlueprint;
  dayMinutes?: number | null;
  includePendingWriting?: boolean;
  picks: ExamPicks;
}): ExamStructure {
  const { edition, structure } = readLearnerExamContent(blueprint);

  return toMockStructure({
    dayMinutes,
    noticeQuestions: edition.questionCount,
    ownerId: blueprint.ownerId,
    structure: toChosenStructure({ includePendingWriting, picks, structure }),
  });
}

export function readScheduledStructure({
  blueprint,
  date,
  goal,
  settings,
}: {
  blueprint: LearnerExamBlueprint | null;
  date: Date;
  goal: Pick<Goal, "dailyMinutes" | "kind" | "targetDate"> | null;
  settings: unknown;
}) {
  if (!blueprint || !goal) {
    return null;
  }

  const dayMinutes = getGoalDayMinutes({ date, goal, planSettings: settings });
  return readMockStructure({ blueprint, dayMinutes, picks: readExamPicks(settings) });
}

export function readUnpickedChoices({
  blueprint,
  picks,
}: {
  blueprint: LearnerExamBlueprint | null;
  picks: ExamPicks;
}): UnpickedChoice[] {
  return blueprint
    ? listUnpickedChoices({ picks, structure: readLearnerExamContent(blueprint).structure })
    : [];
}

export function readMockSizeSource(blueprint: LearnerExamBlueprint | null): MockSizeSource {
  if (!blueprint) {
    return UNSTATED_SIZE;
  }

  const { edition, structure } = readLearnerExamContent(blueprint);

  return getMockSizeSource({
    examName: formatExamName(blueprint),
    noticeQuestions: edition.questionCount,
    ownerId: blueprint.ownerId,
    structure,
  });
}
