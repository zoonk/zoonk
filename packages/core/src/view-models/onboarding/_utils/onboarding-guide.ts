import { type Goal, type GoalKind } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type ExamChoiceView } from "../../../exams/choices/exam-choice-contract";
import { type LessonOneHeld } from "../../../sessions/next-hold-contract";
import { guideQuestionGroup } from "../guide-questions";
import { type OnboardingStep, type OnboardingView } from "../onboarding-contract";
import { type OnboardingGuide, toOnboardingGuide } from "../onboarding-guide-contract";
import {
  getAnsweredQuestions,
  hasPersonalized,
  isJobExam,
  isPlanRevealOwed,
} from "../onboarding-steps";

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

/** A job the learner's own words already said is in the goal's name or on its card. */
function readAnsweredJob({ details: stored, kind }: Pick<Goal, "details" | "kind">): string[] {
  const details = isJsonObject(stored) ? stored : {};
  const job = getString(details, "targetPosition");

  return job && isJobExam({ details, kind }) && getAnsweredQuestions(details).includes("target")
    ? [job]
    : [];
}

/** The required questions' answers, by the names the learner saw: an exam's country, job, version. */
function readGoalAnswers({
  choices,
  goal,
  pickedCountry,
}: {
  choices: readonly ExamChoiceView[];
  goal: Pick<Goal, "details" | "kind">;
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

  return [...(pickedCountry ? [pickedCountry] : []), ...readAnsweredJob(goal), ...versions];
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
    hasPersonalized({ details: isJsonObject(details) ? details : {}, kind }) ||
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
      goal,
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
