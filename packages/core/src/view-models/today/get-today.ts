import "server-only";
import { type Goal } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type z } from "zod";
import { type Allowance } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { getExamDocument } from "../../exams/exam-document";
import { type ExamMomentView } from "../../exams/view/exam-view-contract";
import { loadExamMoment } from "../../exams/view/load-exam-moment";
import { loadGoalRebuild } from "../../goals/_utils/goal-country-views";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getNextMidnight } from "../../learner/_utils/local-time";
import { readGoalMissionPicks, readGoalNext, readStudyZone } from "../../learner/facts/goal-next";
import { readLessonStates } from "../../learner/facts/lesson-states";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { readProfileQuestionState } from "../../learner/facts/profile-questions";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readTodayFocusTest } from "../../learner/placement/focus-test-summary";
import {
  type GoalUploadRequest,
  toGoalUploadRequest,
} from "../../library/sources/goal-upload-request";
import { listGoalChangeNotices } from "../../library/sources/source-change-notices";
import { getCurrentMemoryInsight } from "../../memory/insights/get-current-memory-insight";
import { type MemoryInsightView } from "../../memory/memory-contract";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { readPathItems } from "../../plans/path/path-items";
import { isPathLesson, listPathBlocks } from "../../plans/path/path-stages";
import { getStartOfWeek, toIsoDate } from "../../plans/path/plan-date";
import { measurePreparation } from "../../preparation/section-preparation";
import { getNextProfileQuestion } from "../../profile/questions/_utils/profile-question-state";
import { readLearnerWeek } from "../../progress/_utils/learner-week";
import { type TodayStudySessionInput } from "../../sessions/contract";
import { toGoalMissions } from "../../sessions/missions/goal-missions";
import { type GoalNext } from "../../stops/goal-next-contract";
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

  const items = (await readPathItems(userId, goal.id)) ?? [];
  const { known, studied, total } = countLessonProgress(items.filter((item) => isPathLesson(item)));
  const done = known + studied;

  return { lessons: { done, total }, measure: "lessons", value: total > 0 ? done / total : 0 };
}

async function hasFinishedBlock(userId: string, goalId: string): Promise<boolean> {
  return listPathBlocks((await readPathItems(userId, goalId)) ?? []).some(
    ({ closer, lessons }) =>
      closer?.status !== "todo" &&
      lessons.some((item) => item.status === "done") &&
      lessons.every((item) => item.status !== "todo"),
  );
}

/** An empty message has nothing to say. */
async function loadSourceChange(goalId: string): Promise<string | null> {
  const result = await listGoalChangeNotices({ goalId });
  const message = result.status === "ready" ? result.notices[0]?.message : null;
  return message || null;
}

async function loadLessonStatus(next: GoalNext): Promise<TodayFields["lessonStatus"]> {
  const lessonIds =
    next.status === "study"
      ? [...next.block.stops, next.returning].flatMap((stop) => stop?.lessonId ?? [])
      : [];

  const states = await readLessonStates(lessonIds);
  return Object.fromEntries([...states].map(([lessonId, state]) => [lessonId, state.status]));
}

async function loadNotices({ goal, today }: { goal: Goal; today: Date }) {
  const [allowance, examChoice, sourceChange, practice, uploadRequest, rebuild] = await Promise.all(
    [
      getAllowance(),
      loadOpenExamChoice(goal),
      loadSourceChange(goal.id),
      hasPronunciationDue(goal),
      toGoalUploadRequest(goal),
      loadGoalRebuild(goal),
    ],
  );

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
    uploadRequest,
  };
}

async function loadProfileQuestion({
  goal,
  next,
}: {
  goal: Goal;
  next: GoalNext;
}): Promise<TodayFields["profileQuestion"]> {
  const untouched =
    next.status === "study" &&
    next.block.stops.every((stop) => stop.status === "todo" || stop.status === "active");

  return untouched
    ? getNextProfileQuestion({ goal, state: await readProfileQuestionState(goal.userId) })
    : null;
}

async function readAdmittedToday({
  owned,
  timeZone,
}: {
  owned: Admitted;
  timeZone?: string;
}): Promise<GoalTodayResult> {
  const { userId } = owned;
  const { displayName, id, kind, title } = owned.goal;
  const [zone, now] = await Promise.all([readStudyZone(userId, id, timeZone), getRequestInstant()]);
  const goal = { ...owned.goal, timezone: zone };
  const today = getActivityDay({ finishedAt: now, goal });

  const [next, picks, week, progress, notices, firstBlockFinished] = await Promise.all([
    readGoalNext(userId, id, zone),
    readGoalMissionPicks(userId, id, zone),
    readLearnerWeek(userId, toIsoDate(today)),
    loadProgress({ now, owned, timeZone: zone, today }),
    loadNotices({ goal, today }),
    kind === "exam" ? hasFinishedBlock(userId, id) : true,
  ]);

  if (!next) {
    return { goal: { displayName, id, kind, title }, status: "preparing", userId };
  }

  const [lessonStatus, profileQuestion] = await Promise.all([
    loadLessonStatus(next),
    loadProfileQuestion({ goal, next }),
  ]);

  const { practice, ...shown } = notices;
  const focusTest = readTodayFocusTest({ firstBlockFinished, goal });

  return {
    status: "ready",
    today: {
      ...shown,
      dayEndsAt: getNextMidnight({ localDate: today, timeZone: zone }).getTime(),
      focusTest,
      goal: { displayName, examDocument: getExamDocument(goal), id, kind, title },
      lessonStatus,
      missions: toGoalMissions({ goalId: id, next, picks }),
      next,
      notice: pickGoalTodayNotice({ ...shown, focusTest, practice, profileQuestion }),
      profileQuestion,
      progress,
      userId,
      week,
    },
  };
}

/**
 * Today for the signed-in learner's goal: what comes next, the day's missions, the week and the
 * goal's measure. It makes no write: a stop's start makes the day's record.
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
