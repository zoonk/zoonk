import { type Goal, prisma } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { searchCourses } from "../../courses/search-courses";
import { toCountryChoice } from "../../goals/_utils/content-country-view";
import { findActiveGoalId, loadGoalViews } from "../../goals/_utils/goal-view";
import { readCourseStart } from "../../goals/course-start-details";
import { type GoalView } from "../../goals/goal-contract";
import { readGoalOpening } from "../../goals/read-goal-opening";
import { LANGUAGE_REASON_VIEWS, toLanguageAimView } from "../../language/aims/language-aims";
import { findOwnedGoal, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { readProfileQuestionState } from "../../learner/facts/profile-questions";
import { readReadingScripts } from "../../learner/facts/reading-scripts";
import { readRecentCountries } from "../../learner/facts/recent-countries";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readWarmUpState } from "../../library/warm-ups/claim-warm-up";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { toIsoDate } from "../../plans/path/plan-date";
import { type NoSitting } from "../../plans/plan-view-contract";
import { findLearningProfileView } from "../../profile/_utils/learning-profile-view";
import {
  getStateProfileSteps,
  toProfileQuestionsView,
} from "../../profile/questions/_utils/profile-question-state";
import { findExamNotice } from "./_utils/onboarding-exam-notice";
import { toOnboardingGoalView } from "./_utils/onboarding-goal-view";
import { findOnboardingGoalIds, readDetail } from "./_utils/onboarding-goals";
import {
  hasSubjectQuestions,
  readOnboardingPlacement,
  readQuickTestMinutes,
} from "./_utils/onboarding-placement";
import {
  type OnboardingDateProblem,
  type OnboardingLibraryCourse,
  type OnboardingStep,
  type OnboardingView,
} from "./onboarding-contract";
import {
  getFollowUpQuestions,
  getPathOnboardingSteps,
  getStepsThatDecideWhatFollows,
  isBookedExam,
  isPlanRevealOwed,
} from "./onboarding-steps";

export type PathOnboardingView = OnboardingView;

export type OnboardingResult =
  | {
      onboarding: OnboardingView;
      initialTest: Awaited<ReturnType<typeof readOnboardingPlacement>>;
      status: "ready";
    }
  | { status: "notFound" | "unauthorized" };

function getDateProblem({
  goalDate,
  noSitting,
  today,
}: {
  goalDate: string | null;
  noSitting: NoSitting | null;
  today: string;
}): OnboardingDateProblem | null {
  if (goalDate === today) {
    return { kind: "today" };
  }

  if (goalDate !== null && goalDate < today) {
    return { kind: "passed" };
  }

  return noSitting ? { kind: "noSitting", ...noSitting } : null;
}

const COURSE_KINDS = new Set(["exam", "learn"]);

/** Match published courses in the learner's language again after answers may have narrowed the subject. */
async function findLibraryCourse({
  goal,
  steps,
}: {
  goal: Pick<Goal, "details" | "kind" | "language" | "title">;
  steps: OnboardingStep[];
}): Promise<OnboardingLibraryCourse | null> {
  if (!COURSE_KINDS.has(goal.kind) || hasSubjectQuestions(steps)) {
    return null;
  }

  const [course] = await searchCourses({
    filterByLanguage: true,
    language: goal.language,
    limit: 1,
    query: readDetail(goal.details, "subject") || goal.title,
  });

  if (!course) {
    return null;
  }

  const chapterCount = await prisma.courseChapter.count({ where: { courseId: course.id } });

  return {
    brandSlug: course.organization.slug,
    chapterCount,
    courseId: course.id,
    courseSlug: course.slug,
    title: course.title,
  };
}

function chooseOnboardingSteps({
  bookedExam,
  dateProblem,
  details,
  earlierGoals,
  goal,
  notice,
  profile,
  profileState,
  started,
  tailor,
  view,
}: {
  bookedExam: boolean;
  dateProblem: OnboardingDateProblem | null;
  details: Record<string, unknown>;
  earlierGoals: number;
  goal: Pick<Goal, "details" | "kind" | "language" | "planRevealedAt" | "replacesGoalId">;
  notice: Awaited<ReturnType<typeof findExamNotice>>;
  profile: Awaited<ReturnType<typeof findLearningProfileView>>;
  profileState: Awaited<ReturnType<typeof readProfileQuestionState>>;
  started: boolean;
  tailor?: boolean;
  view: GoalView;
}): OnboardingStep[] {
  if (started && !tailor) {
    return ["plan"];
  }

  const stepOptions = {
    goal: {
      dateProblem: dateProblem?.kind ?? null,
      daysUnknown: notice.daysUnknown || notice.fromMaterial,
      details,
      hasUnpickedChoice: notice.hasUnpickedChoice,
      hasUnpickedRequiredChoice: notice.hasUnpickedRequiredChoice,
      kind: goal.kind,
      planRevealed: goal.planRevealedAt !== null,
      replacesGoalId: goal.replacesGoalId,
      targetDate: view.examDate,
    },
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    profileSteps: getStateProfileSteps({ goal, state: profileState }),
  };

  const publicDate =
    notice.fromMaterial || bookedExam ? null : (notice.examDays?.days[0] ?? notice.examDate);

  return getPathOnboardingSteps({ ...stepOptions, publicDate });
}

/** Requires ownership; uncached so every answer immediately changes the remaining screens. */
export async function getPathOnboarding({
  goalId,
  includeCurrentTest = false,
  locale = "en",
  tailor,
}: {
  goalId: string;
  includeCurrentTest?: boolean;
  locale?: SupportedLocale;
  /** Every step still ahead, also once the first lesson was started. */
  tailor?: boolean;
}): Promise<OnboardingResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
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
    warmUp,
    profileState,
  ] = await Promise.all([
    findLearningProfileView({
      knownProfile: readLearningProfile(userId),
      readRecentCountries,
      userId,
    }),
    findActiveGoalId(userId),
    findOnboardingGoalIds(goal),
    findExamNotice({ details, goal, goalDate, today }),
    readPlanReadiness({ goalId: goal.id, userId }),
    readGoalOpening(goal),
    readWarmUpState(goal.warmUpId),
    readProfileQuestionState(userId),
  ]);

  const [earlierGoals, [view]] = await Promise.all([
    prisma.goal.count({ where: { id: { notIn: goalIds }, userId } }),
    loadGoalViews({
      activeGoalId,
      goals: [goal],
      readRecentCountries,
      readScripts: readReadingScripts,
      readSubscription: readActiveSubscription,
    }),
  ]);

  if (!view) {
    return { status: "notFound" };
  }

  const dateProblem = getDateProblem({ goalDate, noSitting: notice.noSitting, today });
  const bookedExam = isBookedExam({ details, kind: goal.kind });

  const plannedSteps = chooseOnboardingSteps({
    bookedExam,
    dateProblem,
    details,
    earlierGoals,
    goal,
    notice,
    profile,
    profileState,
    started,
    tailor,
    view,
  });

  const courseStart = readCourseStart(details);

  const [test, libraryCourse] = await Promise.all([
    readOnboardingPlacement({
      goal,
      includeCurrentTest,
      requested: details.placementRequested === true,
      steps: plannedSteps,
    }),
    courseStart ? null : findLibraryCourse({ goal, steps: plannedSteps }),
  ]);

  const placement = test?.placement ?? null;
  const steps = plannedSteps.filter((step) => step !== "placement" || placement !== null);

  return {
    initialTest: includeCurrentTest && steps[0] === "placement" ? test : null,
    onboarding: {
      bookedExam,
      contentCountry: {
        defaultCountry: goal.kind === "exam" ? null : view.languageCountry,
        picked:
          details.contentCountrySource === "picked"
            ? toCountryChoice({ code: goal.contentCountry, language: goal.language })
            : null,
        suggested: view.suggested,
      },
      dateProblem: dateProblem?.kind === "noSitting" ? dateProblem : null,
      decidesWhatFollows: getStepsThatDecideWhatFollows(goal.kind),
      examChoices: notice.choices,
      examDays: bookedExam ? null : notice.examDays,
      examSubjects: notice.subjects,
      firstLesson,
      followUps: getFollowUpQuestions(details),
      generationId: goal.generationRunId,
      goal: toOnboardingGoalView({ kind: goal.kind, view }),
      goalIds,
      languageAim:
        goal.kind === "language"
          ? {
              ...toLanguageAimView({ details, targetLanguage: goal.targetLanguage }),
              reasons: LANGUAGE_REASON_VIEWS,
            }
          : null,
      libraryCourse,
      placement,
      planReadiness: planReadiness ?? { readingNotice: false, ready: false },
      planRevealed: !isPlanRevealOwed(goal),
      profile: toProfileQuestionsView({ locale, state: profileState }),
      quickTestMinutes: readQuickTestMinutes({ kind: goal.kind, placement }),
      steps,
      warmUp,
    },
    status: "ready",
  };
}
