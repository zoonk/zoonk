import { type Goal, type GoalKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type ExamChoiceView } from "../../../exams/choices/exam-choice-contract";
import { type LessonOneHeld } from "../../../sessions/next-hold-contract";
import { guideQuestionGroup } from "../guide-questions";
import { type OnboardingStep, type OnboardingView } from "../onboarding-contract";
import { type OnboardingGuide, toOnboardingGuide } from "../onboarding-guide-contract";
import { hasPersonalized, isPlanRevealOwed } from "../onboarding-steps";

/**
 * From confirming a goal to starting a first lesson nobody has written. A language's takes 70 to 95
 * seconds, with its chapter when its level has none.
 */
const PREPARATION_MINUTES = 2;
const EXAM_PREPARATION_MINUTES = { noticeRead: 3, noticeUnread: 4 } as const;

/** Lesson 1 after its plan's topics and chapters, measured on courses nobody had written. */
const PLAN_FIRST_MINUTES = 4;

export function getPreparationMinutes({
  examBlueprintId,
  kind,
  waitsForPlan = false,
}: {
  examBlueprintId?: string | null;
  kind: GoalKind;
  /** Lesson 1 is the plan's own, in a course nobody has outlined (`opensOnUnwrittenPlan`). */
  waitsForPlan?: boolean;
}): number | null {
  switch (kind) {
    case "exam":
      return examBlueprintId
        ? EXAM_PREPARATION_MINUTES.noticeRead
        : EXAM_PREPARATION_MINUTES.noticeUnread;
    case "language":
    case "learn":
      return waitsForPlan ? PLAN_FIRST_MINUTES : PREPARATION_MINUTES;
    case "explain":
      return null;
    default:
      return kind satisfies never;
  }
}

/** The optional questions the guide counts: the goal's own, and About you's after them. */
export function countGuideQuestions({
  required,
  steps,
}: {
  required: readonly OnboardingStep[];
  steps: readonly OnboardingStep[];
}): { aboutYouQuestions: number; planQuestions: number } {
  const groups = steps
    .filter((step) => !required.includes(step))
    .map((step) => guideQuestionGroup(step));

  return {
    aboutYouQuestions: groups.filter((group) => group === "aboutYou").length,
    planQuestions: groups.filter((group) => group === "goal").length,
  };
}

/** The required questions' answers, by the names the learner saw: the exam's country, its version. */
function readGoalAnswers({
  choices,
  pickedCountry,
}: {
  choices: readonly ExamChoiceView[];
  pickedCountry: string | null;
}): string[] {
  const versions = choices
    .filter((choice) => choice.required)
    .flatMap(({ options, subjects }) =>
      subjects.map((subject) => {
        const option = options.find(({ name }) => name === subject);
        return option?.shortName ?? subject;
      }),
    );

  return pickedCountry ? [pickedCountry, ...versions] : versions;
}

/**
 * Whether the learner answered, took or skipped anything optional of this goal's. About you isn't
 * asked of a language goal, so what an earlier goal answered says nothing there.
 */
function isPersonalized({
  goal: { details, kind },
  profile,
}: {
  goal: Pick<Goal, "details" | "kind">;
  profile: OnboardingView["profile"];
}): boolean {
  return (
    hasPersonalized(isJsonObject(details) ? details : {}) ||
    (kind !== "language" && profile.questions.some((question) => question.status !== null))
  );
}

export function readGuide({
  earlierGoals,
  firstLesson,
  goal,
  hold,
  pickedCountry,
  plannedSteps,
  profile,
  required,
  testMinutes,
  waitsForPlan,
  choices,
}: {
  choices: readonly ExamChoiceView[];
  earlierGoals: number;
  firstLesson: OnboardingView["firstLesson"];
  goal: Pick<Goal, "details" | "examBlueprintId" | "kind" | "planRevealedAt" | "questionsLaterAt">;
  hold: LessonOneHeld | null;
  /** The country the learner chose when asked, an exam's required question. */
  pickedCountry: { name: string } | null;
  plannedSteps: readonly OnboardingStep[];
  profile: OnboardingView["profile"];
  required: readonly OnboardingStep[];
  testMinutes: number | null;
  waitsForPlan: boolean;
}): OnboardingGuide {
  const counts = countGuideQuestions({ required, steps: plannedSteps });
  const writing = !hold && (!firstLesson || firstLesson.status === "writing");

  return toOnboardingGuide({
    ...counts,
    answered: isPersonalized({ goal, profile }),
    firstGoal: earlierGoals === 0,
    goalAnswers: readGoalAnswers({
      choices,
      pickedCountry: goal.kind === "exam" ? (pickedCountry?.name ?? null) : null,
    }),
    lesson: {
      hold,
      preparationMinutes: writing ? getPreparationMinutes({ ...goal, waitsForPlan }) : null,
      state: firstLesson?.status ?? "writing",
      title: firstLesson?.title ?? null,
    },
    planRevealed: !isPlanRevealOwed(goal),
    questionsLater: goal.questionsLaterAt !== null,
    requiredLeft: required.length > 0,
    testMinutes,
  });
}
