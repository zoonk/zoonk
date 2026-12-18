import { type Goal, type GoalKind } from "@zoonk/db";
import { type ExamChoiceView } from "../../../exams/choices/exam-choice-contract";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingStep,
  type OnboardingView,
} from "../onboarding-contract";
import { type OnboardingGuide, toOnboardingGuide } from "../onboarding-guide-contract";
import { isPlanRevealOwed } from "../onboarding-steps";

/** Production medians from confirming a goal to starting its first lesson (December 2026). */
const PREPARATION_MINUTES = { language: 1, learn: 2 } as const;
const EXAM_PREPARATION_MINUTES = { noticeRead: 3, noticeUnread: 4 } as const;

const FLOW_STEPS: ReadonlySet<OnboardingStep> = new Set(["buddy", "placement", "plan"]);

export function getPreparationMinutes({
  examBlueprintId,
  kind,
}: {
  examBlueprintId?: string | null;
  kind: GoalKind;
}): number | null {
  switch (kind) {
    case "exam":
      return examBlueprintId
        ? EXAM_PREPARATION_MINUTES.noticeRead
        : EXAM_PREPARATION_MINUTES.noticeUnread;
    case "language":
    case "learn":
      return PREPARATION_MINUTES[kind];
    case "explain":
      return null;
    default:
      return kind satisfies never;
  }
}

function isGoalQuestion(step: OnboardingStep): boolean {
  return (ONBOARDING_QUESTIONS as readonly string[]).includes(step);
}

/** The optional questions the guide counts: the goal's own, and About you's after them. */
export function countGuideQuestions({
  required,
  steps,
}: {
  required: readonly OnboardingStep[];
  steps: readonly OnboardingStep[];
}): { aboutYouQuestions: number; planQuestions: number } {
  const optional = steps.filter((step) => !required.includes(step) && !FLOW_STEPS.has(step));

  return {
    aboutYouQuestions: optional.filter((step) => !isGoalQuestion(step)).length,
    planQuestions: optional.filter((step) => isGoalQuestion(step)).length,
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

export function readGuide({
  earlierGoals,
  firstLesson,
  goal,
  pickedCountry,
  plannedSteps,
  required,
  testMinutes,
  choices,
}: {
  choices: readonly ExamChoiceView[];
  earlierGoals: number;
  firstLesson: OnboardingView["firstLesson"];
  goal: Pick<Goal, "examBlueprintId" | "kind" | "planRevealedAt" | "questionsLaterAt">;
  /** The country the learner chose when asked, an exam's required question. */
  pickedCountry: { name: string } | null;
  plannedSteps: readonly OnboardingStep[];
  required: readonly OnboardingStep[];
  testMinutes: number | null;
}): OnboardingGuide {
  const counts = countGuideQuestions({ required, steps: plannedSteps });
  const writing = !firstLesson || firstLesson.status === "writing";

  return toOnboardingGuide({
    ...counts,
    firstGoal: earlierGoals === 0,
    goalAnswers: readGoalAnswers({
      choices,
      pickedCountry: goal.kind === "exam" ? (pickedCountry?.name ?? null) : null,
    }),
    lesson: {
      preparationMinutes: writing ? getPreparationMinutes(goal) : null,
      state: firstLesson?.status ?? "writing",
      title: firstLesson?.title ?? null,
    },
    personalized: counts.planQuestions + counts.aboutYouQuestions === 0,
    planRevealed: !isPlanRevealOwed(goal),
    questionsLater: goal.questionsLaterAt !== null,
    requiredLeft: required.length > 0,
    testMinutes,
  });
}
