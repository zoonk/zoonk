import "server-only";
import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { getActiveGoalPractice } from "@zoonk/core/goals/get-active-goal-settings";
import { getLanguageTodayView } from "@zoonk/core/view-models/language/get-language-today-view";
import { type LanguageTodayView } from "@zoonk/core/view-models/language/language-view-contract";
import {
  type GoalTodayResult,
  type GoalTodayView,
  getToday,
} from "@zoonk/core/view-models/today/get-today";
import { type LearnerBuddy, getLearnerBuddy } from "../lib/learn/learner-buddy";
import { getReadAt } from "../lib/learn/read-at";
import { getStudyTimeZone } from "../lib/learner/learner-clock";

export type TodayScreenData = {
  buddy: LearnerBuddy;
  language: LanguageTodayView | null;
  lessons: boolean;
  mocks: MockOptionsView | null;
  today: GoalTodayView;
};

export type TodayScreenResult =
  | Exclude<GoalTodayResult, { status: "ready" }>
  | { data: TodayScreenData; readAt: number; status: "ready" };

type Goal = GoalTodayView["goal"];

async function loadLanguageToday(goal: Goal) {
  if (goal.kind !== "language") {
    return null;
  }

  const result = await getLanguageTodayView({ goalId: goal.id });
  return result.status === "ready" ? result.today : null;
}

/** Offered to every learner: the chooser says what a subscription unlocks. */
async function loadTodayMocks(goal: Goal) {
  if (goal.kind !== "exam") {
    return null;
  }

  const result = await getMockOptions({ goalId: goal.id });
  const view = result.status === "ready" ? result.view : null;

  return view && (view.running || view.options.length > 0) ? view : null;
}

/** Only reads: a set that isn't open yet is shown as it will open, and opening it is the learner's own tap. */
export async function loadTodayScreen(): Promise<TodayScreenResult> {
  const result = await getToday({ timeZone: await getStudyTimeZone() });

  if (result.status !== "ready") {
    return result;
  }

  const { today } = result;

  const [buddy, readAt, mocks, practice, language] = await Promise.all([
    getLearnerBuddy(),
    getReadAt(),
    loadTodayMocks(today.goal),
    getActiveGoalPractice(today.goal.id),
    loadLanguageToday(today.goal),
  ]);

  return { data: { buddy, ...practice, language, mocks, today }, readAt, status: "ready" };
}
