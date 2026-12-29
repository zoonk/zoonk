import { type Goal, db, matching, tables } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { toCountryChoice } from "../../goals/_utils/content-country-view";
import { findActiveGoalId, loadGoalViews } from "../../goals/_utils/goal-view";
import { opensOnUnwrittenPlan } from "../../goals/find-opening";
import { findInstrumentChoice } from "../../goals/match-instrument";
import { readGoalOpening } from "../../goals/read-goal-opening";
import { LANGUAGE_REASON_VIEWS, toLanguageAimView } from "../../language/aims/language-aims";
import { loadLanguageStart } from "../../language/levels/current-language-level";
import { type OwnedGoal, findOwnedGoal, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { readProfileQuestionState } from "../../learner/facts/profile-questions";
import { readReadingScripts } from "../../learner/facts/reading-scripts";
import { readRecentCountries } from "../../learner/facts/recent-countries";
import { isFirstLessonUnknown } from "../../plans/_utils/first-lesson-unknown";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { toIsoDate } from "../../plans/path/plan-date";
import { findLearningProfileView } from "../../profile/_utils/learning-profile-view";
import {
  getStateProfileSteps,
  toProfileQuestionsView,
} from "../../profile/questions/_utils/profile-question-state";
import { getDateProblem } from "./_utils/date-problem";
import { readLevelTestMinutes } from "./_utils/level-test-minutes";
import { findExamNotice } from "./_utils/onboarding-exam-notice";
import { toOnboardingGoalView } from "./_utils/onboarding-goal-view";
import { findOnboardingGoalIds } from "./_utils/onboarding-goals";
import { readGuide } from "./_utils/onboarding-guide";
import { readOnboardingPlacement, readQuickTestMinutes } from "./_utils/onboarding-placement";
import { type OnboardingStep, type OnboardingView } from "./onboarding-contract";
import {
  type StepGoal,
  getPathOnboardingSteps,
  getStepsThatDecideWhatFollows,
  isBookedExam,
  isPlanRevealOwed,
  isRequiredStep,
} from "./onboarding-steps";

export type OnboardingResult =
  | {
      onboarding: OnboardingView;
      initialTest: Awaited<ReturnType<typeof readOnboardingPlacement>>;
      status: "ready";
    }
  | { status: "notFound" | "unauthorized" };

function chooseOnboardingSteps({
  bookedExam,
  earlierGoals,
  goal,
  instrument,
  notice,
  profile,
  profileState,
  stepGoal,
}: {
  bookedExam: boolean;
  earlierGoals: number;
  goal: Pick<Goal, "details" | "kind" | "language" | "planRevealedAt" | "replacesGoalId">;
  instrument: OnboardingView["instrument"];
  notice: Awaited<ReturnType<typeof findExamNotice>>;
  profile: Awaited<ReturnType<typeof findLearningProfileView>>;
  profileState: Awaited<ReturnType<typeof readProfileQuestionState>>;
  stepGoal: StepGoal;
}): OnboardingStep[] {
  const stepOptions = {
    goal: {
      ...stepGoal,
      daysUnknown: notice.daysUnknown || notice.fromMaterial,
      hasUnpickedChoice: notice.hasUnpickedChoice,
      planRevealed: goal.planRevealedAt !== null,
      replacesGoalId: goal.replacesGoalId,
    },
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    // Who the learner is changes none of an instrument's lessons, which are the same for everyone.
    profileSteps: instrument ? [] : getStateProfileSteps({ goal, state: profileState }),
  };

  const publicDate =
    notice.fromMaterial || bookedExam ? null : (notice.examDays?.days[0] ?? notice.examDate);

  return getPathOnboardingSteps({ ...stepOptions, publicDate });
}

function readSetup({
  goal,
  plannedSteps,
  required,
  started,
  tailor,
  test,
}: {
  goal: Pick<Goal, "kind" | "planRevealedAt" | "questionsLaterAt">;
  plannedSteps: OnboardingStep[];
  required: readonly OnboardingStep[];
  started: boolean;
  tailor?: boolean;
  test: Awaited<ReturnType<typeof readOnboardingPlacement>>;
}): Pick<OnboardingView, "canTailor" | "placement" | "planRevealed" | "steps"> {
  const whole = plannedSteps.filter((step) => step !== "placement" || test !== null);
  const leftForLater = (started || goal.questionsLaterAt !== null) && !tailor;
  const kept = whole.filter((step) => required.includes(step) || step === "plan");
  const steps = leftForLater ? kept : whole;
  const planRevealed = !isPlanRevealOwed(goal);

  return {
    canTailor: whole.length > 1,
    placement: steps.includes("placement") && test ? test.placement : null,
    planRevealed,
    steps,
  };
}

/** The country the learner chose when asked, never one the goal's words or their home gave. */
function readPickedCountry({
  contentCountry,
  details,
  language,
}: Pick<Goal, "contentCountry" | "details" | "language">) {
  return isJsonObject(details) && details.contentCountrySource === "picked"
    ? toCountryChoice({ code: contentCountry, language })
    : null;
}

async function readGoalInstrument({
  kind,
  language,
  primaryCourseId,
}: Pick<Goal, "kind" | "language" | "primaryCourseId">): Promise<OnboardingView["instrument"]> {
  if (kind !== "learn" || !primaryCourseId) {
    return null;
  }

  const course = await db.query.courses.findFirst({
    columns: { instrument: true },
    where: { id: primaryCourseId },
  });

  return findInstrumentChoice({ id: course?.instrument ?? null, language });
}

/** Whether the plan can be called ready yet, and whether lesson 1 comes only after it. */
async function readLessonWait({
  firstLesson,
  goal,
  planReadiness,
}: {
  firstLesson: OnboardingView["firstLesson"];
  goal: Goal;
  planReadiness: Awaited<ReturnType<typeof readPlanReadiness>>;
}): Promise<{ readiness: OnboardingView["planReadiness"]; waitsForPlan: boolean }> {
  // A first lesson taken from the plan has no skill of its own, so the wait for it stays the plan's.
  const isPlanFirst = async () =>
    firstLesson
      ? goal.kind === "language" && (await loadLanguageStart(goal)) === "A2"
      : opensOnUnwrittenPlan({ ...goal, hasMaterial: false });

  const [isPending, waitsForPlan] = await Promise.all([
    planReadiness?.ready ? isFirstLessonUnknown({ firstLesson, goal }) : true,
    goal.openingSkill === null && isPlanFirst(),
  ]);

  return {
    readiness: { readingNotice: planReadiness?.readingNotice ?? false, ready: !isPending },
    waitsForPlan,
  };
}

type OnboardingOptions = {
  includeCurrentTest?: boolean;
  locale?: SupportedLocale;
  tailor?: boolean;
};

/** Requires ownership; uncached so every answer immediately changes the remaining screens. */
export async function getPathOnboarding({
  goalId,
  ...options
}: OnboardingOptions & { goalId: string }): Promise<OnboardingResult> {
  const owned = await findOwnedGoal(goalId);
  return owned.status === "ready" ? readPathOnboarding({ ...options, owned }) : owned;
}

/** Internal: `owned` comes from the learner's session. */
export async function readPathOnboarding({
  includeCurrentTest = false,
  locale = "en",
  owned: { goal, userId },
  tailor,
}: OnboardingOptions & {
  owned: Extract<OwnedGoal, { status: "ready" }>;
}): Promise<OnboardingResult> {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const goalDate = goal.targetDate ? toIsoDate(goal.targetDate) : null;

  const today = toIsoDate(
    getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) }),
  );

  const [
    profile,
    activeGoalId,
    goalIds,
    notice,
    planReadiness,
    { firstLesson, started },
    profileState,
    instrument,
  ] = await Promise.all([
    findLearningProfileView({
      knownProfile: readLearningProfile(userId),
      readRecentCountries,
      userId,
    }),
    findActiveGoalId(userId, undefined, db, goal.organizationId),
    findOnboardingGoalIds(goal),
    findExamNotice({ details, goal, goalDate, today }),
    readPlanReadiness({ goalId: goal.id, userId }),
    readGoalOpening(goal),
    readProfileQuestionState(userId),
    readGoalInstrument(goal),
  ]);

  const [earlierGoals, [view]] = await Promise.all([
    db.$count(
      tables.goals,
      matching.goals({
        id: { notIn: [...goalIds] },
        kind: { ne: "explain" },
        ...(goal.organizationId && { organizationId: goal.organizationId }),
        userId,
      }),
    ),
    loadGoalViews({
      activeGoalId,
      goals: [goal],
      readRecentCountries,
      readScripts: readReadingScripts,
    }),
  ]);

  if (!view) {
    return { status: "notFound" };
  }

  const { readiness, waitsForPlan } = await readLessonWait({ firstLesson, goal, planReadiness });

  const dateProblem = getDateProblem({ goalDate, noSitting: notice.noSitting, today });
  const bookedExam = isBookedExam({ details, kind: goal.kind });

  const stepGoal = {
    dateProblem: dateProblem?.kind ?? null,
    details,
    hasUnpickedRequiredChoice: notice.hasUnpickedRequiredChoice,
    kind: goal.kind,
    targetDate: view.examDate,
  };

  const plannedSteps = chooseOnboardingSteps({
    bookedExam,
    earlierGoals,
    goal,
    instrument,
    notice,
    profile,
    profileState,
    stepGoal,
  });

  const test = await readOnboardingPlacement({
    goal,
    includeCurrentTest,
    requested: details.placementRequested === true,
    steps: plannedSteps,
  });

  const required = plannedSteps.filter((step) => isRequiredStep({ goal: stepGoal, step }));
  const setup = readSetup({ goal, plannedSteps, required, started, tailor, test });
  const { placement, steps } = setup;
  const profileQuestions = toProfileQuestionsView({ locale, state: profileState });
  const quickTestMinutes = readQuickTestMinutes({ kind: goal.kind, placement });

  return {
    initialTest: includeCurrentTest && steps[0] === "placement" ? test : null,
    onboarding: {
      ...setup,
      bookedExam,
      contentCountry: {
        defaultCountry: goal.kind === "exam" ? null : view.languageCountry,
        picked: readPickedCountry(goal),
        suggested: view.suggested,
      },
      dateProblem: dateProblem?.kind === "noSitting" ? dateProblem : null,
      decidesWhatFollows: getStepsThatDecideWhatFollows(goal.kind),
      examChoices: notice.choices,
      examDays: bookedExam ? null : notice.examDays,
      examSubjects: notice.subjects,
      firstLesson,
      generationId: goal.generationRunId,
      goal: toOnboardingGoalView({ kind: goal.kind, view }),
      goalIds,
      guide: readGuide({
        choices: notice.choices,
        earlierGoals,
        firstLesson,
        goal,
        pickedCountry: readPickedCountry(goal),
        plannedSteps,
        profile: profileQuestions,
        required,
        testMinutes: readLevelTestMinutes({ goal, steps: plannedSteps }),
        waitsForPlan,
      }),
      instrument,
      languageAim:
        goal.kind === "language"
          ? {
              ...toLanguageAimView({ details, targetLanguage: goal.targetLanguage }),
              reasons: LANGUAGE_REASON_VIEWS,
            }
          : null,
      planReadiness: readiness,
      profile: profileQuestions,
      quickTestMinutes,
      required: required.filter((step) => steps.includes(step)),
    },
    status: "ready",
  };
}
