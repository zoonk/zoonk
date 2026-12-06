import { type Goal, type GoalKind } from "@zoonk/db";
import "server-only";
import { type Allowance } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { loadGoalDateKind } from "../../exams/_utils/goal-date-estimate";
import { type ExamChoiceView } from "../../exams/choices/exam-choice-contract";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { loadExamChoiceViews } from "../../exams/choices/load-exam-choices";
import { type ExamDocument, getExamDocument } from "../../exams/exam-document";
import { type ExamMomentView } from "../../exams/view/exam-view-contract";
import { loadExamMoment } from "../../exams/view/load-exam-moment";
import { loadGoalRebuild } from "../../goals/_utils/goal-country-views";
import { getCurrentSuggestedGoal } from "../../goals/suggestions/get-current-suggested-goal";
import { type SuggestedGoalView } from "../../goals/suggestions/suggested-goal-contract";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { type TodayFocusTest } from "../../learner/placement/focus-test-contract";
import { type LessonGenerationState } from "../../library/generation/lesson-generation-state";
import {
  type GoalUploadRequest,
  toGoalUploadRequest,
} from "../../library/sources/goal-upload-request";
import { listGoalChangeNotices } from "../../library/sources/source-change-notices";
import { type MemoryInsightView } from "../../memory/memory-contract";
import { type ShortPlanToday, loadShortPlanDay } from "../../plans/_utils/load-short-plan-day";
import {
  type TodayPlanChangeView,
  loadTodayPlanChange,
} from "../../plans/_utils/today-plan-change";
import { type MockFundingView } from "../../plans/mock-funding-contract";
import { daysBetween } from "../../plans/planner/plan-calendar";
import { type PlanStatus } from "../../preparation/plan-status";
import { withCappedNext } from "../../sessions/_utils/capped-next";
import { type ReadStudyDay, readStudyDay } from "../../sessions/_utils/read-study-day";
import { type TodayStudySessionInput } from "../../sessions/contract";
import { type DayView } from "../../sessions/day-view";
import { getLessonShare } from "../syllabus/lesson-share";
import { type TodayAdmission, admitToday } from "./_utils/admit-today";
import { countLessonsLeftToday } from "./_utils/count-lessons-left-today";
import { readDaySession } from "./_utils/day-session";
import { listEarlierWork } from "./_utils/earlier-work";
import { loadAroundSession } from "./_utils/load-around-session";
import { loadFocusTestSuggestion } from "./_utils/load-focus-test-suggestion";
import { loadDayMockFunding } from "./_utils/load-mock-funding";
import { hasStudiedOn } from "./_utils/studied-on-day";
import { hasPronunciationDue } from "./_utils/today-pronunciation";
import { type TodayNoticeKind, pickTodayNotice } from "./today-notice";
import { type TodayWeeklyChallenge, type WeeklyActivityCard } from "./weekly-activity-card";

type TodayGoal = {
  displayName: string;
  /** The date is the likely day of an exam edition whose notice isn't out yet. */
  dateEstimated: boolean;
  /** From the session's learner-local day; null without a date or after it passed. */
  daysLeft: number | null;
  examDocument: ExamDocument;
  id: string;
  kind: GoalKind;
  targetDate: Date | null;
  title: string;
};

/** Exam goals use preparation; other planned goals use studied/known lesson share. */
type TodayProgress =
  | { measure: "preparation"; status: PlanStatus | null; value: number; weekGain: number }
  | {
      /** today counts unfinished plan items in the session, once each. */
      lessons: { done: number; today: number; total: number };
      measure: "lessons";
      status: PlanStatus | null;
      value: number;
    };

export type TodayView = {
  allowance?: Allowance | null;
  /** Earlier unfinished teaching, in saved order, without a promise that it fits one session. */
  earlierWork?: { id: string | null; title: string }[];
  exam: ExamMomentView | null;
  /** Suggests an exam goal's Focus test in its first week, while its time doesn't cover everything. */
  focusTest: TodayFocusTest | null;
  /** Unselected options are not studied until the learner chooses. */
  examChoice: ExamChoiceView | null;
  goal: TodayGoal;
  insight: MemoryInsightView | null;
  /** No entry until a block's lesson is selected. */
  lessonStatus: Record<string, LessonGenerationState["status"]>;
  /** Exact saved contribution explaining a lighter day, welcome backs included; null without one. */
  mockFunding: MockFundingView | null;
  /** The one notice Today shows, the most pressing first; null when nothing needs saying. */
  notice: TodayNoticeKind | null;
  /** Only actionable changes; proposals wait while the expired-trial notice owns the suggestion slot. */
  planChange: TodayPlanChangeView | null;
  progress: TodayProgress | null;
  /**
   * New lessons the learner asked for (another country or audience) while they're being written,
   * or after writing them stopped; null when none are owed.
   */
  rebuild: "failed" | "preparing" | null;
  session: DayView;
  /** Class-test day sequence; null for other plans. */
  shortPlan: ShortPlanToday | null;
  /** The newest change to the source material the goal follows, in a sentence. */
  sourceChange: string | null;
  /** A learner who studied today never sees a napping buddy. */
  studiedToday: boolean;
  suggestedGoal: SuggestedGoalView | null;
  /** The document research couldn't read, asked of the learner until they upload or dismiss it. */
  uploadRequest: GoalUploadRequest | null;
  /** The authenticated viewer who produced this read, retained across delayed delivery. */
  userId: string;
  weeklyActivities?: WeeklyActivityCard[];
  weeklyChallenge: TodayWeeklyChallenge | null;
};

export type TodayViewResult =
  | { status: "goalNotActive"; userId: string }
  /** No goal yet: the apps open onboarding, or first offer the suggested goal when there's one. */
  | { status: "noGoal"; suggestedGoal: SuggestedGoalView | null; userId: string }
  | { status: "notFound" }
  | {
      goal: Pick<TodayGoal, "id" | "kind" | "title" | "displayName">;
      status: "preparing";
      userId: string;
    }
  | { status: "ready"; today: TodayView }
  | { status: "unauthorized" };

function getDaysLeft({ localDate, targetDate }: { localDate: Date; targetDate: Date | null }) {
  const days = targetDate ? daysBetween(localDate, targetDate) : -1;
  return days >= 0 ? days : null;
}

function toTodayProgress({
  lessons,
  lessonsToday,
  preparation,
}: Pick<Awaited<ReturnType<typeof loadAroundSession>>, "lessons" | "preparation"> & {
  lessonsToday: number;
}): TodayProgress | null {
  if (preparation.status !== "ready") {
    return null;
  }

  const { status, value, weekGain } = preparation.preparation;

  if (!lessons) {
    return { measure: "preparation", status, value, weekGain };
  }

  return {
    lessons: { ...lessons, today: lessonsToday },
    measure: "lessons",
    status,
    value: getLessonShare(lessons),
  };
}

async function loadSessionDay({
  day,
  goal,
  userId,
}: {
  day: ReadStudyDay;
  goal: Goal;
  userId: string;
}) {
  const studySession = day.session;

  const shortPlan = await loadShortPlanDay({
    goal,
    source: day.selection
      ? {
          items: day.selection.items,
          phases: day.selection.phases,
          settings: day.selection.state.settings,
        }
      : undefined,
    today: studySession.localDate,
  });

  const [studied, { lessonStates, session }, exam] = await Promise.all([
    hasStudiedOn({ localDate: studySession.localDate, userId }),
    readDaySession(day),
    loadExamMoment({
      goal,
      includesMockExams: studySession.examAccess.includesMockExams,
      shortPlan,
      today: studySession.localDate,
    }),
  ]);

  return { exam, lessonStates, shortPlan, studied, studySession: session };
}

async function loadOpenExamChoice(goal: Goal): Promise<ExamChoiceView | null> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const saved = await readSavedPlan(goal.userId, goal.id);

  const choices = await loadExamChoiceViews({
    examBlueprintId: goal.examBlueprintId,
    picks: readExamPicks(saved?.settings),
  });

  return choices.find((choice) => choice.subjects.length === 0) ?? null;
}

/** An empty message has nothing to say, as main's notice drew nothing for one. */
async function loadSourceChange(goalId: string): Promise<string | null> {
  const result = await listGoalChangeNotices({ goalId });
  const message = result.status === "ready" ? result.notices[0]?.message : null;
  return message || null;
}

async function readAdmittedToday({
  admission: { owned },
  showsMapReview,
  timeZone,
}: {
  admission: Extract<TodayAdmission, { status: "admitted" }>;
  showsMapReview?: boolean;
  timeZone?: string;
}): Promise<TodayViewResult> {
  const { userId } = owned;
  const { id, kind, targetDate, title } = owned.goal;

  const now = await getRequestInstant();
  const day = await readStudyDay({ goal: owned.goal, now, showsMapReview, timeZone, userId });

  if (!day) {
    return {
      goal: { displayName: owned.goal.displayName, id, kind, title },
      status: "preparing",
      userId,
    };
  }

  const mockFunding = await loadDayMockFunding({
    goal: owned.goal,
    localDate: day.session.localDate,
    selection: day.selection,
  });

  const [
    sessionDay,
    around,
    suggestedGoal,
    planChange,
    dateKind,
    examChoice,
    sourceChange,
    pronunciationDue,
    focusTest,
    uploadRequest,
    allowance,
    rebuild,
  ] = await Promise.all([
    loadSessionDay({ day, goal: owned.goal, userId }),
    loadAroundSession({ owned, selection: day.selection, session: day.session, timeZone }),
    getCurrentSuggestedGoal(),
    loadTodayPlanChange({ goal: owned.goal, now, timeZone }),
    loadGoalDateKind(owned.goal, day.blueprint),
    loadOpenExamChoice(owned.goal),
    loadSourceChange(id),
    hasPronunciationDue(owned.goal),
    loadFocusTestSuggestion({ goal: owned.goal, localDate: day.session.localDate, timeZone }),
    toGoalUploadRequest(owned.goal),
    getAllowance(),
    loadGoalRebuild(owned.goal).then((state) => (state === "none" ? null : state)),
  ]);

  const { exam, lessonStates, shortPlan, studied } = sessionDay;

  const { view: studySession } = await withCappedNext({
    allowance,
    userId,
    view: sessionDay.studySession,
  });

  const insight = around.insight.status === "ready" ? around.insight.insight : null;

  const lessonsToday = around.lessons
    ? await countLessonsLeftToday({ selectedItems: day.selection?.items, session: studySession })
    : 0;

  const studiedToday = studied || studySession.minutes.done > 0;

  const notice = pickTodayNotice({
    host: {
      practice: pronunciationDue,
      sourceChange: sourceChange !== null,
      uploadRequest: uploadRequest !== null,
    },
    today: {
      exam,
      examChoice,
      focusTest,
      insight,
      planChange,
      rebuild,
      session: studySession,
      studiedToday,
      suggestedGoal,
    },
  });

  return {
    status: "ready",
    today: {
      allowance,
      earlierWork: listEarlierWork({ day, session: studySession }),
      exam,
      examChoice,
      focusTest,
      goal: {
        dateEstimated: dateKind.estimated,
        daysLeft: getDaysLeft({ localDate: studySession.localDate, targetDate }),
        displayName: owned.goal.displayName,
        examDocument: getExamDocument(owned.goal),
        id,
        kind,
        targetDate,
        title,
      },
      insight,
      lessonStatus: Object.fromEntries(
        [...lessonStates].map(([lessonId, state]) => [lessonId, state.status]),
      ),
      mockFunding,
      notice,
      planChange,
      progress: toTodayProgress({ ...around, lessonsToday }),
      rebuild,
      session: studySession,
      shortPlan,
      sourceChange,
      studiedToday,
      suggestedGoal,
      uploadRequest,
      userId,
      weeklyActivities: around.weekly.activities,
      weeklyChallenge: around.weekly.legacy,
    },
  };
}

/** Read-only preview or saved session; logical references require Open's POST and prefetch never creates or settles a day. */
export async function getTodayView(
  input: TodayStudySessionInput & { showsMapReview?: boolean },
): Promise<TodayViewResult> {
  "use cache: private";

  const admission = await admitToday(input.goalId);

  return admission.status === "admitted" ? readAdmittedToday({ admission, ...input }) : admission;
}
