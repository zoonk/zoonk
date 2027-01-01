import "server-only";
import { type ExamFactsContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type Goal } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type ExamEdition, type ExamStructure } from "../../library/exams/blueprint-contract";
import { getGroupLabel } from "../../library/exams/group-label";
import { getSubjectQuestions } from "../../library/exams/subject-questions";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { toIsoDate } from "../../plans/path/plan-date";
import { type EditionExamDays, getExamEditionDays } from "./exam-edition-days";
import { countSittingDays } from "./exam-sitting-days";
import { findLearnerSitting } from "./exam-sittings";
import { loadChosenExamNotice } from "./load-chosen-exam-notice";
import { readExamMonth, readExamYear } from "./named-exam-time";

const MAX_RULES = 8;
const MAX_FORMATS = 4;
const MAX_TEXT = 240;

type FactsGoal = Pick<
  Goal,
  "createdAt" | "details" | "examBlueprintId" | "id" | "kind" | "language" | "timezone"
>;

function shorten(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}

function getOtherDates(edition: ExamEdition): ExamFactsContext["otherDates"] {
  return edition.dates
    .filter((date) => date.kind !== "exam")
    .toSorted((first, second) => first.date.localeCompare(second.date))
    .map((date) => ({ date: date.date, label: date.label }));
}

function toSubject({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): ExamFactsContext["subjects"][number] {
  const questions = getSubjectQuestions({ structure, subject });
  const fromLatestEdition = subject.questions === null && questions !== null;

  return {
    group: getGroupLabel({ structure, subject }),
    name: subject.name,
    questions,
    ...(fromLatestEdition ? { fromLatestEdition } : {}),
  };
}

function getGoalToday(goal: FactsGoal): string {
  return toIsoDate(getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) }));
}

function readNoticeDays({
  edition,
  goal,
  structure,
  today,
}: {
  edition: ExamEdition;
  goal: FactsGoal;
  structure: ExamStructure;
  today: string;
}): EditionExamDays {
  return getExamEditionDays({
    edition,
    examMonth: readExamMonth(goal.details),
    examYear: readExamYear(goal.details),
    from: today,
    sittingDays: countSittingDays(structure),
  });
}

export async function loadExamNoticeFacts(
  goal: FactsGoal,
  { blueprint: knownBlueprint }: { blueprint?: LearnerExamBlueprint | null } = {},
): Promise<ExamFactsContext | null> {
  const notice = await loadChosenExamNotice({ blueprint: knownBlueprint, goal });

  if (!notice) {
    return null;
  }

  const { edition, fromMaterial, name, questionsSource, structure } = notice;
  const today = getGoalToday(goal);
  const { days, estimated } = readNoticeDays({ edition, goal, structure, today });

  return {
    days: days.map((day) => ({ date: day.date, label: day.label })),
    formats: structure.formats.slice(0, MAX_FORMATS).map((format) => shorten(format.description)),
    fromMaterial,
    name,
    official: days.length > 0 && !estimated && !fromMaterial,
    otherDates: estimated ? [] : getOtherDates(edition),
    questionCount: edition.questionCount ?? structure.mock?.totalQuestions ?? null,
    questionsSource,
    rules: structure.rules.slice(0, MAX_RULES).map((rule) => shorten(rule.text)),
    scoring: structure.mock?.scoring.description ?? null,
    source: edition.noticeUrl,
    subjects: structure.subjects.map((subject) => toSubject({ structure, subject })),
  };
}

export type OfficialExamDate = { date: string; source: string | null };

/** For a date the learner set off the notice: the next day of the notice's sitting in that month. */
export async function findOfficialDateConflict({
  goal,
  targetDate,
}: {
  goal: FactsGoal;
  targetDate: string;
}): Promise<OfficialExamDate | null> {
  const notice = await loadChosenExamNotice({ goal });

  if (!notice || notice.fromMaterial) {
    return null;
  }

  const { edition, structure } = notice;
  const today = getGoalToday(goal);
  const { days, estimated } = readNoticeDays({ edition, goal, structure, today });

  if (estimated || days.some((day) => day.date === targetDate)) {
    return null;
  }

  const sitting = findLearnerSitting({ days, from: today, goalDate: targetDate }) ?? [];
  const next = sitting.find((day) => day.date >= today);

  return next ? { date: next.date, source: edition.noticeUrl } : null;
}
