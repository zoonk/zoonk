import "server-only";
import { type Goal } from "@zoonk/db";
import { getAllowance } from "../../entitlements/get-allowance";
import { getExamDocument } from "../../exams/exam-document";
import { loadTodayExam } from "../../exams/view/load-today-exam";
import { loadGoalRebuild } from "../../goals/_utils/goal-country-views";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getNextMidnight } from "../../learner/_utils/local-time";
import { readDuePronunciation } from "../../learner/facts/due-pronunciation";
import { readGoalMissionPicks } from "../../learner/facts/goal-next";
import { readLessonStates } from "../../learner/facts/lesson-states";
import { readTodayFocusTest } from "../../learner/placement/focus-test-summary";
import { toGoalUploadRequest } from "../../library/sources/goal-upload-request";
import { listGoalChangeNotices } from "../../library/sources/source-change-notices";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { readPathItems } from "../../plans/path/path-items";
import { listPathBlocks } from "../../plans/path/path-stages";
import { toIsoDate } from "../../plans/path/plan-date";
import { readLearnerWeek } from "../../progress/_utils/learner-week";
import { endedOnboardingToday, toGoalMissions } from "../../sessions/missions/goal-missions";
import { type GoalAgenda, type GoalStop } from "../../stops/goal-next-contract";
import { loadOpenExamChoice } from "./open-exam-choice";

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

async function hasPronunciationDue(goal: Goal): Promise<boolean> {
  if (goal.kind !== "language" || !goal.targetLanguage) {
    return false;
  }

  return (await readDuePronunciation(goal.userId, goal.targetLanguage)) !== null;
}

async function loadNotices({ goal, today }: { goal: Goal; today: Date }) {
  const [
    allowance,
    { exam, examOver },
    examChoice,
    sourceChange,
    pronunciationDue,
    uploadRequest,
    rebuild,
  ] = await Promise.all([
    getAllowance(),
    loadTodayExam({ goal, today }),
    loadOpenExamChoice(goal),
    loadSourceChange(goal.id),
    hasPronunciationDue(goal),
    toGoalUploadRequest(goal),
    loadGoalRebuild(goal),
  ]);

  return {
    allowance,
    exam,
    examChoice,
    examOver,
    pronunciationDue,
    rebuild,
    sourceChange,
    uploadRequest,
  };
}

/** Whether each lesson is written, by its id. */
export async function loadLessonStatus(stops: readonly (GoalStop | null)[]) {
  const states = await readLessonStates(stops.flatMap((stop) => stop?.lessonId ?? []));
  return Object.fromEntries([...states].map(([lessonId, state]) => [lessonId, state.status]));
}

/**
 * What a goal's home shows around what's next, for an owned goal in its own zone. Null while its
 * plan has nothing to go on to.
 */
export async function loadGoalDay({
  goal,
  next: pending,
  now,
}: {
  goal: Goal & { timezone: string };
  next: Promise<GoalAgenda | null>;
  now: Date;
}) {
  const { displayName, id, kind, timezone, title, userId } = goal;
  const today = getActivityDay({ finishedAt: now, goal });

  const [next, picks, week, { examOver, pronunciationDue, ...notices }, firstBlockFinished] =
    await Promise.all([
      pending,
      readGoalMissionPicks(userId, id, timezone),
      readLearnerWeek(userId, id, toIsoDate(today)),
      loadNotices({ goal, today }),
      kind === "exam" ? hasFinishedBlock(userId, id) : true,
    ]);

  if (!next) {
    return null;
  }

  const [onboardingMissions, dailyMissionsTomorrow] = await Promise.all([
    loadOnboardingMissionsView({ goalId: id, stops: next, userId }),
    endedOnboardingToday({ goal, now }),
  ]);

  return {
    day: {
      ...notices,
      dailyMissionsTomorrow,
      dayEndsAt: getNextMidnight({ localDate: today, timeZone: timezone }).getTime(),
      examOver: examOver && next.status !== "finished",
      focusTest: readTodayFocusTest({ firstBlockFinished, goal }),
      goal: { displayName, examDocument: getExamDocument(goal), id, kind, title },
      missions: toGoalMissions({ goalId: id, next, picks }),
      onboardingMissions,
      userId,
      week,
    },
    pronunciationDue,
  };
}
