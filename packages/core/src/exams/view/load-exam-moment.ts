import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { readFinishedMockCount } from "../../learner/facts/finished-mocks";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import {
  type ShortPlanToday,
  getDayBeforePlan,
  loadShortPlanDay,
} from "../../plans/_utils/load-short-plan-day";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { parsePlanPhases } from "../../plans/planner/plan-state";
import { getExamCalendar, toStageDates } from "../_utils/exam-calendar";
import { getExamName } from "../exam-name";
import {
  getExamDayChecklist,
  getExamStage,
  getFinalStretchStart,
} from "../final-stretch/final-stretch-rules";
import { listExamTools } from "./_utils/exam-tools";
import { loadExamWork } from "./_utils/exam-work";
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
  includesMockExams,
  shortPlan: selectedShortPlan,
  today,
}: {
  shortPlan?: ShortPlanToday | null;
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
  includesMockExams: boolean;
  today: Date;
}): Promise<ExamMomentView | null> {
  if (goal.kind !== "exam") {
    return null;
  }

  const [blueprint, finalStretchStart] = await Promise.all([
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
    readSavedPlan(goal.userId, goal.id).then((plan) =>
      getFinalStretchStart(parsePlanPhases(plan?.phases)),
    ),
  ]);

  const calendar = getExamCalendar({ blueprint, goal });
  const stage = getExamStage({ examDays: toStageDates(calendar), finalStretchStart, today });

  if (stage === "preparing") {
    return null;
  }

  const [work, mocksTaken, result, shortPlan] = await Promise.all([
    loadExamWork({ goalId: goal.id, today }),
    readFinishedMockCount(goal.userId, goal.id),
    prisma.examResult.findUnique({ select: { id: true }, where: { goalId: goal.id } }),
    selectedShortPlan === undefined ? loadShortPlanDay({ goal, today }) : selectedShortPlan,
  ]);

  const hasChecklist = CHECKLIST_STAGES.has(stage);
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;

  return {
    checklist: hasChecklist ? getExamDayChecklist(blueprint) : [],
    day: pickDay({
      days: calendar.stageDays.length > 0 ? calendar.stageDays : calendar.days,
      today,
    }),
    dayBefore: getDayBeforePlan({ includesMockExams, shortPlan, today }),
    examName: getExamName({ blueprint, goal }),
    mocksTaken,
    prepared: work.prepared,
    resultReported: result !== null,
    sessionsDone: work.sessionsDone,
    stage,
    timeZone: calendar.timeZone,
    tools: hasChecklist ? listExamTools(structure) : [],
  };
}
