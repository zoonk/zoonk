import "server-only";
import { type Goal } from "@zoonk/db";
import { type z } from "zod";
import { type Allowance } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { getExamDocument } from "../../exams/exam-document";
import { type ExamMomentView } from "../../exams/view/exam-view-contract";
import { loadExamMoment } from "../../exams/view/load-exam-moment";
import { loadGoalRebuild } from "../../goals/_utils/goal-country-views";
import { getCurrentSuggestedGoal } from "../../goals/suggestions/get-current-suggested-goal";
import { type SuggestedGoalView } from "../../goals/suggestions/suggested-goal-contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readLessonStates } from "../../learner/facts/lesson-states";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readTodayFocusTest } from "../../learner/placement/focus-test-summary";
import {
  type GoalUploadRequest,
  toGoalUploadRequest,
} from "../../library/sources/goal-upload-request";
import { listGoalChangeNotices } from "../../library/sources/source-change-notices";
import { getCurrentMemoryInsight } from "../../memory/insights/get-current-memory-insight";
import { type MemoryInsightView } from "../../memory/memory-contract";
import { readPathItems } from "../../plans/path/path-items";
import { isPathLesson, isPathLessonFinished } from "../../plans/path/path-progress";
import { getStartOfWeek, toIsoDate } from "../../plans/planner/plan-calendar";
import { measurePreparation } from "../../preparation/section-preparation";
import { readLearnerWeek } from "../../progress/_utils/learner-week";
import { type TodayStudySessionInput } from "../../sessions/contract";
import { loadGoalMissions } from "../../sessions/missions/goal-missions";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { type GoalNext } from "../../sets/set-contract";
import { type TodayAdmission, admitToday } from "./_utils/admit-today";
import { loadOpenExamChoice } from "./_utils/open-exam-choice";
import { hasPronunciationDue } from "./_utils/today-pronunciation";
import { type todayViewSchema } from "./today-contract";
import { type GoalTodayNoticeKind, pickGoalTodayNotice } from "./today-notice";

type TodayFields = z.infer<typeof todayViewSchema>;

/** Today, read from what comes next in the goal. */
export type GoalTodayView = Omit<TodayFields, "notice"> & {
  allowance: Allowance | null;
  /** The exam's eve, its day and what follows it; null on every other day. */
  exam: ExamMomentView | null;
  insight: MemoryInsightView | null;
  /** The one notice Today shows, the most pressing first; null when nothing needs saying. */
  notice: GoalTodayNoticeKind | null;
  suggestedGoal: SuggestedGoalView | null;
  /** The document research couldn't read, asked of the learner until they upload or dismiss it. */
  uploadRequest: GoalUploadRequest | null;
};

export type GoalTodayResult =
  | Exclude<TodayAdmission, { status: "admitted" }>
  | { status: "ready"; today: GoalTodayView };

type Admitted = Extract<TodayAdmission, { status: "admitted" }>["owned"];

/** Exam goals measure preparation; other goals the share of their path's lessons studied or known. */
async function loadProgress({
  now,
  owned: { goal, userId },
  today,
  timeZone,
}: {
  now: Date;
  owned: Admitted;
  today: Date;
  timeZone: string;
}): Promise<TodayFields["progress"]> {
  if (goal.kind === "explain") {
    return null;
  }

  if (goal.kind === "exam") {
    const inputs = await readPreparationInputs(userId, goal.id);
    const weekStart = getStartOfLocalDay({ localDate: getStartOfWeek(today), timeZone });
    const value = measurePreparation({ ...inputs, asOf: now }).value;
    const before = measurePreparation({ ...inputs, asOf: weekStart }).value;
    return { measure: "preparation", value, weekGain: value - before };
  }

  const lessons = ((await readPathItems(userId, goal.id)) ?? []).filter((item) =>
    isPathLesson(item),
  );

  const done = lessons.filter((item) => isPathLessonFinished(item)).length;
  const total = lessons.length;

  return { lessons: { done, total }, measure: "lessons", value: total > 0 ? done / total : 0 };
}

/** An empty message has nothing to say. */
async function loadSourceChange(goalId: string): Promise<string | null> {
  const result = await listGoalChangeNotices({ goalId });
  const message = result.status === "ready" ? result.notices[0]?.message : null;
  return message || null;
}

async function loadLessonStatus(next: GoalNext): Promise<TodayFields["lessonStatus"]> {
  const lessonIds =
    next.status === "set" ? next.set.stops.flatMap((stop) => stop.lessonId ?? []) : [];

  const states = await readLessonStates(lessonIds);
  return Object.fromEntries([...states].map(([lessonId, state]) => [lessonId, state.status]));
}

async function loadNotices({ goal, today }: { goal: Goal; today: Date }) {
  const [allowance, examChoice, sourceChange, practice, uploadRequest, rebuild, suggestedGoal] =
    await Promise.all([
      getAllowance(),
      loadOpenExamChoice(goal),
      loadSourceChange(goal.id),
      hasPronunciationDue(goal),
      toGoalUploadRequest(goal),
      loadGoalRebuild(goal),
      getCurrentSuggestedGoal(),
    ]);

  const [exam, insight] = await Promise.all([
    loadExamMoment({
      goal,

      today,
    }),
    getCurrentMemoryInsight({ goalId: goal.id }),
  ]);

  return {
    allowance,
    exam,
    examChoice,
    insight: insight.status === "ready" ? insight.insight : null,
    practice,
    rebuild,
    sourceChange,
    suggestedGoal,
    uploadRequest,
  };
}

async function readAdmittedToday({
  owned,
  timeZone,
}: {
  owned: Admitted;
  timeZone?: string;
}): Promise<GoalTodayResult> {
  const { goal, userId } = owned;
  const { displayName, id, kind, title } = goal;
  const now = await getRequestInstant();
  const next = await loadGoalNext({ goal, now, timeZone });

  if (!next) {
    return { goal: { displayName, id, kind, title }, status: "preparing", userId };
  }

  const zone = getAnswerTimeZone({ goal, timeZone });
  const today = getActivityDay({ finishedAt: now, goal, timeZone });

  const [missions, week, progress, lessonStatus, notices] = await Promise.all([
    loadGoalMissions({ goal, next, now }),
    readLearnerWeek(userId, toIsoDate(today)),
    loadProgress({ now, owned, timeZone: zone, today }),
    loadLessonStatus(next),
    loadNotices({ goal, today }),
  ]);

  const { practice, ...shown } = notices;

  // The test is offered in an exam goal's first week, until it's started or dismissed.
  const focusTest = readTodayFocusTest({ goal, localDate: today, timeShort: true, timeZone: zone });

  return {
    status: "ready",
    today: {
      ...shown,
      focusTest,
      goal: { displayName, examDocument: getExamDocument(goal), id, kind, title },
      lessonStatus,
      missions,
      next,
      notice: pickGoalTodayNotice({ ...shown, focusTest, practice }),
      progress,
      userId,
      week,
    },
  };
}

/**
 * Today for the signed-in learner's goal: what comes next, the day's missions, the week and the
 * goal's measure. It makes no write: a stop's start opens its set and the day's record.
 */
export async function getToday(input: TodayStudySessionInput): Promise<GoalTodayResult> {
  "use cache: private";

  const admission = await admitToday(input.goalId);

  if (admission.status !== "admitted") {
    return admission;
  }

  const { goal, userId } = admission.owned;

  return inLearnerScript(
    await readAdmittedToday({ owned: admission.owned, timeZone: input.timeZone }),
    { language: getGoalContentLanguage(goal), learnerText: ["displayName"], userId },
  );
}
