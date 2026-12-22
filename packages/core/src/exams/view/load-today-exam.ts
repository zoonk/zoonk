import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { readFinishedMockCount } from "../../learner/facts/finished-mocks";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readStudyDayCount } from "../../learner/facts/study-days";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { toIsoDate } from "../../plans/path/plan-date";
import { parsePlanSettings } from "../../plans/path/plan-state";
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

type TodayExam = {
  exam: ExamMomentView | null;
  /** The exam's last day passed and the learner hasn't chosen to keep studying. */
  examOver: boolean;
};

const NO_EXAM: TodayExam = { exam: null, examOver: false };

/** The exam's card on Today, only on the days it has something to say, and whether the exam is over. */
export async function loadTodayExam({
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
}): Promise<TodayExam> {
  if (goal.kind !== "exam") {
    return NO_EXAM;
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

  if (stage === "preparing" || stage === "finalStretch") {
    return NO_EXAM;
  }

  const over = stage === "afterExam";

  const [mocksTaken, sessionsDone, result, plan] = await Promise.all([
    readFinishedMockCount(goal.userId, goal.id),
    readStudyDayCount(goal.userId, goal.id),
    over
      ? prisma.examResult.findUnique({ select: { id: true }, where: { goalId: goal.id } })
      : null,
    over ? readSavedPlan(goal.userId, goal.id) : null,
  ]);

  const examOver = over && !parsePlanSettings(plan?.settings).fullCourse;

  if (result) {
    return { exam: null, examOver };
  }

  const hasChecklist = CHECKLIST_STAGES.has(stage);
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;

  return {
    exam: {
      checklist: hasChecklist ? getExamDayChecklist(blueprint) : [],
      day: pickDay({
        days: calendar.stageDays.length > 0 ? calendar.stageDays : calendar.days,
        today,
      }),
      examName: getExamName({ blueprint, goal }),
      mocksTaken,
      resultReported: false,
      sessionsDone,
      stage,
      timeZone: calendar.timeZone,
      tools: hasChecklist ? listExamTools(structure) : [],
    },
    examOver,
  };
}
