import { type Goal, type ProfileQuestion } from "@zoonk/db";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { type CourseStart, readCourseStart } from "../../goals/course-start-details";
import { readLanguageAim } from "../../language/aims/language-aims";
import { isPlacementSkipped } from "../../learner/placement/placement-contract";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingDateProblem,
  type OnboardingQuestion,
  type OnboardingStep,
} from "./onboarding-contract";

type GoalKind = "exam" | "explain" | "language" | "learn";

type StepGoal = {
  dateProblem?: OnboardingDateProblem["kind"] | null;
  /** An exam whose organizer states no days, so the learner's own is asked. */
  daysUnknown?: boolean;
  details: Record<string, unknown>;
  /** Omit unless the caller loaded notice/plan choices; omission never asks an exam-choice question. */
  hasUnpickedChoice?: boolean;
  /** A choice that makes up the whole exam is unpicked: asked again even after "Decide later". */
  hasUnpickedRequiredChoice?: boolean;
  kind: GoalKind;
  /**
   * A shown plan never asks why again: goals set up before a language goal's reason became its aim
   * have a reason and no aim. Omit only where the reason question doesn't matter.
   */
  planRevealed?: boolean;
  publicDate?: string | null;
  targetDate: string | null;
};

/** A learner can leave for their first lesson at any question, so what matters most comes first. */
const ONBOARDING_QUESTION_ORDER = {
  exam: ["contentCountry", "examChoice", "target", "targetDate", "level", "followUps"],
  explain: ONBOARDING_QUESTIONS,
  language: ["level", "reason", "followUps"],
  learn: ["contentCountry", "level", "purpose", "role", "followUps"],
} as const satisfies Record<StepGoal["kind"], readonly OnboardingQuestion[]>;

type StepProfile = {
  /** Buddy is offered only in the first onboarding; later changes belong to Appearance. */
  hasEarlierGoals: boolean;
  hasBuddy: boolean;
};

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function isRolePurpose(purpose: unknown): boolean {
  return purpose === "work" || purpose === "careerChange";
}

/** Career changes ask for the target role; work goals ask for the current role. */
function hasRoleAnswer(details: Record<string, unknown>): boolean {
  return details.purpose === "careerChange"
    ? hasText(details.targetPosition)
    : hasText(details.role);
}

const EXAM_TARGETS = ["admission", "position", "score"] as const;

/** null means pass/fail only; admission, score, and position describe targets beyond passing. */
export type ExamTarget = (typeof EXAM_TARGETS)[number];

export function readExamTarget(details: Record<string, unknown>): ExamTarget | null {
  return EXAM_TARGETS.find((target) => target === details.examTarget) ?? null;
}

function hasExamTarget(details: Record<string, unknown>): boolean {
  switch (readExamTarget(details)) {
    case "admission":
      return hasText(details.targetCourse) || hasText(details.targetScore);
    case "position":
      return hasText(details.targetPosition);
    case "score":
      return hasText(details.targetScore);
    case null:
      return true;
    default:
      return true;
  }
}

export function isClassTest(details: Record<string, unknown>): boolean {
  return details.classTest === true || details.materialIntent === "exam";
}

/** Includes explicitly skipped questions. */
export function getAnsweredQuestions(details: Record<string, unknown>): string[] {
  return readStringArray(details.answered);
}

/** An explicit no-deadline course answer stays undated when its exam notice is read again. */
export function isCourseDateSkipped(goal: Pick<StepGoal, "details" | "targetDate">): boolean {
  return (
    goal.targetDate === null &&
    readCourseStart(goal.details) !== null &&
    getAnsweredQuestions(goal.details).includes("targetDate")
  );
}

export function isPlacementAhead(details: Record<string, unknown>): boolean {
  return !getAnsweredQuestions(details).includes("placement") && !isPlacementSkipped({ details });
}

/** A skipped question keeps a null answer. */
export function getFollowUps(
  details: Record<string, unknown>,
): { answer: string | null; question: string }[] {
  const followUps = details.followUps;

  if (!Array.isArray(followUps)) {
    return [];
  }

  return followUps.flatMap((item: unknown) =>
    isJsonObject(item) && typeof item.question === "string"
      ? [{ answer: typeof item.answer === "string" ? item.answer : null, question: item.question }]
      : [],
  );
}

export function getFollowUpQuestions(details: Record<string, unknown>): string[] {
  return getFollowUps(details).map(({ question }) => question);
}

/** Course starts already choose subject/depth/order; chapter starts also choose the starting level. */
function isAskedAtCourseStart({
  courseStart,
  question,
}: {
  courseStart: CourseStart;
  question: OnboardingQuestion;
}): boolean {
  return (
    question === "targetDate" ||
    question === "examChoice" ||
    (question === "level" && courseStart.chapterId === null)
  );
}

/** Only a goal whose reading found its content varies by country asks whose country it's for. */
export function asksContentCountry({ details, kind }: Pick<StepGoal, "details" | "kind">): boolean {
  return (kind === "learn" || kind === "exam") && details.countryDependent === true;
}

/** Matching and research wait for it: another country's exam of the same name is another exam. */
export function isExamCountryOwed(goal: Pick<StepGoal, "details" | "kind">): boolean {
  return (
    goal.kind === "exam" &&
    asksContentCountry(goal) &&
    !getAnsweredQuestions(goal.details).includes("contentCountry")
  );
}

function isQuestionMissing({ goal, question }: { goal: StepGoal; question: OnboardingQuestion }) {
  const { details, kind } = goal;
  const courseStart = readCourseStart(details);

  if (courseStart && !isAskedAtCourseStart({ courseStart, question })) {
    return false;
  }

  switch (question) {
    case "contentCountry":
      return asksContentCountry(goal);
    case "purpose":
      return kind === "learn" && !hasText(details.purpose);
    case "role":
      return kind === "learn" && isRolePurpose(details.purpose) && !hasRoleAnswer(details);
    case "reason":
      return kind === "language" && readLanguageAim(details) === null && !goal.planRevealed;
    case "target":
      return kind === "exam" && !hasExamTarget(details);
    case "targetDate":
      return isDateMissing(goal);
    case "followUps":
      return getFollowUpQuestions(details).length > 0;
    case "examChoice":
      return kind === "exam" && goal.hasUnpickedChoice === true;
    case "level":
      return !hasText(details.level);
    default:
      return false;
  }
}

/** Each candidate books their own day, so no notice ever gives it. */
export function isBookedExam(goal: Pick<StepGoal, "details" | "kind">): boolean {
  return goal.kind === "exam" && goal.details.examDay === "booked";
}

function isDateMissing(goal: StepGoal): boolean {
  if (goal.kind !== "exam") {
    return false;
  }

  const confirmPublic =
    Boolean(goal.publicDate) && (goal.targetDate === null || goal.publicDate === goal.targetDate);

  const needsOwnDate = isClassTest(goal.details) || isBookedExam(goal) || goal.daysUnknown === true;

  return Boolean(goal.dateProblem) || confirmPublic || (goal.targetDate === null && needsOwnDate);
}

function picksBuddy({ answered, profile }: { answered: Set<string>; profile: StepProfile }) {
  return !profile.hasEarlierGoals && !profile.hasBuddy && !answered.has("buddy");
}

function isDateGone(goal: StepGoal): boolean {
  return goal.dateProblem === "passed" || goal.dateProblem === "today";
}

/** Where and which: a goal's country and its exam's options. Every other question shapes the plan. */
const SCOPE_QUESTIONS: ReadonlySet<OnboardingStep> = new Set(["contentCountry", "examChoice"]);

/** The questions that shape the plan, which the learner can put off for lesson 1. */
export function isPlanQuestion(step: OnboardingStep): boolean {
  return (ONBOARDING_QUESTIONS as readonly string[]).includes(step) && !SCOPE_QUESTIONS.has(step);
}

/**
 * A step the goal can't be planned without: it has no Skip and lesson 1 waits for it. An exam's
 * country, an exam choice that makes up the whole exam, and a date that has passed.
 */
export function isRequiredStep({ goal, step }: { goal: StepGoal; step: OnboardingStep }): boolean {
  return (
    (step === "contentCountry" && goal.kind === "exam") ||
    (step === "examChoice" && goal.hasUnpickedRequiredChoice === true) ||
    (step === "targetDate" && isDateGone(goal))
  );
}

/** Preserves question order and treats skipped questions as answered. */
export function getMissingQuestions(goal: StepGoal): OnboardingQuestion[] {
  const answered = new Set(getAnsweredQuestions(goal.details));

  return ONBOARDING_QUESTION_ORDER[goal.kind].filter(
    (question) =>
      (question === "targetDate" && isDateGone(goal)) ||
      (question === "examChoice" &&
        goal.kind === "exam" &&
        goal.hasUnpickedRequiredChoice === true) ||
      (!answered.has(question) && isQuestionMissing({ goal, question })),
  );
}

export function getPathOnboardingSteps({
  goal,
  profile,
  profileSteps = [],
  publicDate,
}: {
  /** A learn goal that replaced another continues that finished goal at its course's next level. */
  goal: StepGoal & { replacesGoalId: string | null };
  profile: StepProfile;
  profileSteps?: ProfileQuestion[];
  publicDate?: string | null;
}): OnboardingStep[] {
  if (goal.kind === "explain") {
    return [];
  }

  if (goal.kind === "learn" && goal.replacesGoalId !== null) {
    return ["plan"];
  }

  const answered = new Set(getAnsweredQuestions(goal.details));
  const questions = getMissingQuestions({ ...goal, publicDate });

  const offersPlacement =
    !goal.planRevealed && goal.details.placementPassed !== true && isPlacementAhead(goal.details);

  const required = questions.filter((step) => isRequiredStep({ goal, step }));

  // The buddy speaks from the first required question on, and the required ones lead the rest.
  return [
    ...(picksBuddy({ answered, profile }) ? (["buddy"] as const) : []),
    ...required,
    ...questions.filter((step) => !required.includes(step)),
    ...profileSteps,
    ...(offersPlacement ? (["placement"] as const) : []),
    "plan",
  ];
}

const STEPS_THAT_DECIDE_WHAT_FOLLOWS = {
  exam: ["contentCountry", "examChoice", "purpose"],
  explain: [],
  language: ["reason"],
  learn: ["purpose"],
} as const satisfies Record<GoalKind, readonly OnboardingStep[]>;

/**
 * Steps a client keeps on screen until the answer saves because it can change the goal, the next
 * question, or what that question asks (the purpose decides whether the role question follows
 * and which one). Answered ones count too: Back reopens them.
 */
export function getStepsThatDecideWhatFollows(kind: GoalKind): OnboardingStep[] {
  return [...STEPS_THAT_DECIDE_WHAT_FOLLOWS[kind]];
}

/** Every plan is shown once: until the learner presses the reveal's action, setup isn't over. */
export function isPlanRevealOwed(goal: Pick<Goal, "kind" | "planRevealedAt">): boolean {
  return goal.kind !== "explain" && goal.planRevealedAt === null;
}

export type PathOnboardingStep = OnboardingStep;
