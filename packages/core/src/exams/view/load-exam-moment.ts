import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { readFinishedMockCount } from "../../learner/facts/finished-mocks";
import { readStudyDayCount } from "../../learner/facts/study-days";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { toIsoDate } from "../../plans/path/plan-date";
import { getExamCalendar, toStageDates } from "../_utils/exam-calendar";
import { getExamName } from "../exam-name";
import { getExamDayChecklist, getExamStage } from "../final-stretch/final-stretch-rules";
import { listExamTools } from "./_utils/exam-tools";
import { type ExamMomentView } from "./exam-view-contract";

const CHECKLIST_STAGES = new Set<ExamMomentView["stage"]>(["dayBefore", "examDay"]);

function pickDay({
  days,
  today,
}: {
  days: ReturnType<typeof getExamCalendar>["days"];
  today: Date;
}) {
  const todayIso = toIsoDate(today);
  return days.find((day) => day.date >= todayIso) ?? days.at(-1) ?? null;
}

export async function loadExamMoment({
  goal,
  today,
}: {
  goal: Pick<
    Goal,
    | "createdAt"
    | "details"
    | "examBlueprintId"
    | "id"
    | "kind"
    | "language"
    | "targetDate"
    | "timezone"
    | "title"
    | "userId"
  >;
  today: Date;
}): Promise<ExamMomentView | null> {
  if (goal.kind !== "exam") {
    return null;
  }

  const blueprint = goal.examBlueprintId
    ? await readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
    : null;

  const calendar = getExamCalendar({ blueprint, goal });

  const stage = getExamStage({
    examDate: goal.targetDate,
    examDays: toStageDates(calendar),
    today,
  });

  if (stage === "preparing") {
    return null;
  }

  const [mocksTaken, sessionsDone, result] = await Promise.all([
    readFinishedMockCount(goal.userId, goal.id),
    readStudyDayCount(goal.userId, goal.id),
    prisma.examResult.findUnique({ select: { id: true }, where: { goalId: goal.id } }),
  ]);

  const hasChecklist = CHECKLIST_STAGES.has(stage);
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;

  return {
    checklist: hasChecklist ? getExamDayChecklist(blueprint) : [],
    day: pickDay({
      days: calendar.stageDays.length > 0 ? calendar.stageDays : calendar.days,
      today,
    }),
    examName: getExamName({ blueprint, goal }),
    mocksTaken,
    resultReported: result !== null,
    sessionsDone,
    stage,
    timeZone: calendar.timeZone,
    tools: hasChecklist ? listExamTools(structure) : [],
  };
}
