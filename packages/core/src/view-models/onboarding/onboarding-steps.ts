import { type Goal, type ProfileQuestion } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type CourseStart, readCourseStart } from "../../goals/course-start-details";
import { readLanguageAim } from "../../language/aims/language-aims";
import { isPlacementSkipped } from "../../learner/placement/placement-contract";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { isProfileQuestion } from "../../profile/questions/profile-question-contract";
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
  targetDate: string | null;
};

const ONBOARDING_QUESTION_ORDER = {
  exam: ONBOARDING_QUESTIONS,
  explain: ONBOARDING_QUESTIONS,
  language: ["reason", "level", "followUps", "targetDate", "schedule"],
  learn: ["contentCountry", "purpose", "level", "role", "followUps", "targetDate", "schedule"],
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
  const answered = details.answered;

  return Array.isArray(answered)
    ? answered.filter((item): item is string => typeof item === "string")
    : [];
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

export function getFollowUpQuestions(details: Record<string, unknown>): string[] {
  const followUps = details.followUps;

  if (!Array.isArray(followUps)) {
    return [];
  }

  return followUps.flatMap((item: unknown) =>
    isJsonObject(item) && typeof item.question === "string" ? [item.question] : [],
  );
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
    question === "schedule" ||
    question === "targetDate" ||
    question === "examChoice" ||
    (question === "level" && courseStart.chapterId === null)
  );
}

/** An exam whose country was said or picked has it answered, so only an unplaced one is asked. */
function isContentCountryMissing({ details, kind }: Pick<StepGoal, "details" | "kind">): boolean {
  return (kind === "learn" || kind === "exam") && details.countryDependent === true;
}

/** Matching and research wait for it: another country's exam of the same name is another exam. */
export function isExamCountryOwed(goal: Pick<StepGoal, "details" | "kind">): boolean {
  return (
    goal.kind === "exam" &&
    isContentCountryMissing(goal) &&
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
      return isContentCountryMissing(goal);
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
    case "schedule":
      return true;
    default:
      return false;
  }
}

/** Each candidate books their own day, so no notice ever gives it. */
export function isBookedExam(goal: Pick<StepGoal, "details" | "kind">): boolean {
  return goal.kind === "exam" && goal.details.examDay === "booked";
}

/** A course's notice date is a default: only a learner answer removes its date question. */
function isDateMissing(goal: StepGoal): boolean {
  const undatedExam = isClassTest(goal.details) || isBookedExam(goal) || goal.daysUnknown === true;

  return (
    Boolean(goal.dateProblem) ||
    readCourseStart(goal.details) !== null ||
    (goal.targetDate === null && (goal.kind !== "exam" || undatedExam))
  );
}

function picksBuddy({ answered, profile }: { answered: Set<string>; profile: StepProfile }) {
  return !profile.hasEarlierGoals && !profile.hasBuddy && !answered.has("buddy");
}

function isDateGone(goal: StepGoal): boolean {
  return goal.dateProblem === "passed" || goal.dateProblem === "today";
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

/** Skips known answers and unnecessary placement; daily time comes last so its recommendation reflects placement results. */
export function getOnboardingSteps({
  goal,
  profile,
  profileSteps = [],
}: {
  /** A learn goal that replaced another continues that finished goal at its course's next level. */
  goal: StepGoal & { replacesGoalId: string | null };
  profile: StepProfile;
  profileSteps?: ProfileQuestion[];
}): OnboardingStep[] {
  if (goal.kind === "explain") {
    return [];
  }

  // Continuing a completed plan retains its understood details and time without repeating onboarding.
  if (goal.kind === "learn" && goal.replacesGoalId !== null) {
    return ["plan"];
  }

  const answered = new Set(getAnsweredQuestions(goal.details));
  const questions = getMissingQuestions(goal);

  const offersPlacement =
    !goal.planRevealed && goal.details.placementPassed !== true && isPlacementAhead(goal.details);

  return [
    ...questions.filter((question) => question !== "schedule"),
    ...profileSteps,
    ...(picksBuddy({ answered, profile }) ? (["buddy"] as const) : []),
    ...(offersPlacement ? (["placement"] as const) : []),
    ...questions.filter((question) => question === "schedule"),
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

export function hasOnboardingQuestions(steps: readonly OnboardingStep[]): boolean {
  return steps.some((step) => step !== "plan" && !isProfileQuestion(step));
}

/** Every plan is shown once: until the learner presses the reveal's action, setup isn't over. */
export function isPlanRevealOwed(goal: Pick<Goal, "kind" | "planRevealedAt">): boolean {
  return goal.kind !== "explain" && goal.planRevealedAt === null;
}

export function isGoalSetupLeft(
  goal: Pick<Goal, "details" | "kind" | "planRevealedAt" | "replacesGoalId" | "targetDate">,
): boolean {
  return hasOnboardingQuestions(
    getOnboardingSteps({
      goal: {
        details: isJsonObject(goal.details) ? goal.details : {},
        kind: goal.kind,
        planRevealed: goal.planRevealedAt !== null,
        replacesGoalId: goal.replacesGoalId,
        targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
      },
      profile: { hasBuddy: true, hasEarlierGoals: true },
      profileSteps: [],
    }),
  );
}

export type PathOnboardingStep = Exclude<OnboardingStep, "schedule">;

export function getPathOnboardingSteps({
  publicDate,
  ...options
}: Parameters<typeof getOnboardingSteps>[0] & {
  publicDate?: string | null;
}): PathOnboardingStep[] {
  const { goal } = options;

  const known =
    goal.targetDate !== null && getAnsweredQuestions(goal.details).includes("targetDate");

  const confirmPublic = publicDate && (!goal.targetDate || publicDate === goal.targetDate);

  const askDate =
    goal.kind === "exam" &&
    !known &&
    (Boolean(confirmPublic) ||
      (!goal.targetDate &&
        (isClassTest(goal.details) || isBookedExam(goal) || goal.daysUnknown === true)));

  const steps = getOnboardingSteps(options).filter(
    (step) => step !== "schedule" && step !== "targetDate",
  );

  if (!askDate) {
    return steps;
  }

  const target = steps.findIndex(
    (step) => !ONBOARDING_QUESTIONS.some((question) => step === question),
  );

  return [...steps.slice(0, target), "targetDate", ...steps.slice(target)];
}

export function isGoalPathSetupLeft(goal: Parameters<typeof isGoalSetupLeft>[0]): boolean {
  return hasOnboardingQuestions(
    getPathOnboardingSteps({
      goal: {
        details: isJsonObject(goal.details) ? goal.details : {},
        kind: goal.kind,
        planRevealed: goal.planRevealedAt !== null,
        replacesGoalId: goal.replacesGoalId,
        targetDate: goal.kind === "exam" && goal.targetDate ? toIsoDate(goal.targetDate) : null,
      },
      profile: { hasBuddy: true, hasEarlierGoals: true },
    }),
  );
}
