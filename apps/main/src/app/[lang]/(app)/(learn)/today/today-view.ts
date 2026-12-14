import "server-only";
import { hasLessons } from "@/lib/learn/has-lessons";
import { type LearnerBuddy, getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getReadAt } from "@/lib/learn/read-at";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { type MistakeAvailability } from "@zoonk/core/mistakes/contract";
import { listCurrentUserMistakes } from "@zoonk/core/mistakes/list-current-user-mistakes";
import { getLanguageTodayView } from "@zoonk/core/view-models/language/get-language-today-view";
import { type LanguageTodayView } from "@zoonk/core/view-models/language/language-view-contract";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import {
  type GoalTodayResult,
  type GoalTodayView,
  getToday,
} from "@zoonk/core/view-models/today/get-today";

export type TodayScreenData = {
  buddy: LearnerBuddy;
  examOver: boolean;
  language: LanguageTodayView | null;
  lessons: boolean;
  mistakes: MistakeAvailability;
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

/** After the exam's day Today asks whether the learner goes on, until they say they do. */
async function loadExamOver({ exam, goal }: GoalTodayView): Promise<boolean> {
  if (exam?.stage !== "afterExam") {
    return false;
  }

  const result = await getPlanTabPathView({ goalId: goal.id });
  return result.status === "ready" && !result.view.plan.keepsStudying;
}

async function countOpenMistakes(goalId: string): Promise<MistakeAvailability> {
  const result = await listCurrentUserMistakes({ goalId, limit: 1, offset: 0, status: "open" });
  return result.status === "ready" ? result.availability : { ready: 0, resume: false };
}

export async function loadTodayPractice(goalId: string) {
  const [lessons, mistakes] = await Promise.all([hasLessons(goalId), countOpenMistakes(goalId)]);
  return { lessons, mistakes };
}

/** Only reads: a set that isn't open yet is shown as it will open, and opening it is the learner's own tap. */
export async function loadTodayScreen(): Promise<TodayScreenResult> {
  const result = await getToday({ timeZone: await getStudyTimeZone() });

  if (result.status !== "ready") {
    return result;
  }

  const { today } = result;

  const [buddy, readAt, mocks, practice, language, examOver] = await Promise.all([
    getLearnerBuddy(),
    getReadAt(),
    loadTodayMocks(today.goal),
    loadTodayPractice(today.goal.id),
    loadLanguageToday(today.goal),
    loadExamOver(today),
  ]);

  return {
    data: { buddy, ...practice, examOver, language, mocks, today },
    readAt,
    status: "ready",
  };
}
