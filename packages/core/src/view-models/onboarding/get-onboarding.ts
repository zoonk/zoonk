import { type Goal, prisma } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { searchCourses } from "../../courses/search-courses";
import { findActiveGoalId, loadGoalViews, toGoalPathView } from "../../goals/_utils/goal-view";
import { readCourseStart } from "../../goals/course-start-details";
import { type GoalPathView, type GoalView } from "../../goals/goal-contract";
import { readGoalOpening } from "../../goals/goal-opening";
import { LANGUAGE_REASON_VIEWS, toLanguageAimView } from "../../language/aims/language-aims";
import { findOwnedGoal, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { readProfileQuestionState } from "../../learner/facts/profile-questions";
import { readReadingScripts } from "../../learner/facts/reading-scripts";
import { readRecentCountries } from "../../learner/facts/recent-countries";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readWarmUpState } from "../../library/warm-ups/claim-warm-up";
import { readPlanReadiness } from "../../plans/_utils/plan-readiness";
import { type NoSitting } from "../../plans/plan-view-contract";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { findLearningProfileView } from "../../profile/_utils/learning-profile-view";
import {
  getStateProfileSteps,
  toProfileQuestionsView,
} from "../../profile/questions/_utils/profile-question-state";
import { findExamNotice } from "./_utils/onboarding-exam-notice";
import { toOnboardingGoalView } from "./_utils/onboarding-goal-view";
import { findOnboardingGoalIds } from "./_utils/onboarding-goals";
import {
  hasSubjectQuestions,
  readOnboardingPlacement,
  readQuickTestMinutes,
} from "./_utils/onboarding-placement";
import { toOnboardingRoutine } from "./_utils/onboarding-routine";
import {
  type OnboardingDateProblem,
  type OnboardingLibraryCourse,
  type OnboardingStep,
  type OnboardingView,
} from "./onboarding-contract";
import {
  type PathOnboardingStep,
  getFollowUpQuestions,
  getOnboardingSteps,
  getPathOnboardingSteps,
  getStepsThatDecideWhatFollows,
  isBookedExam,
  isPlanRevealOwed,
} from "./onboarding-steps";

export type OnboardingResult =
  | { onboarding: OnboardingView; status: "ready" }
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
  subject,
}: {
  goal: { kind: string; language: string };
  steps: OnboardingStep[];
  subject: string;
}): Promise<OnboardingLibraryCourse | null> {
  if (!COURSE_KINDS.has(goal.kind) || hasSubjectQuestions(steps)) {
    return null;
  }

  const [course] = await searchCourses({
    filterByLanguage: true,
    language: goal.language,
    limit: 1,
    query: subject,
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
  ordered,
  profile,
  profileState,
  view,
}: {
  bookedExam: boolean;
  dateProblem: OnboardingDateProblem | null;
  details: Record<string, unknown>;
  earlierGoals: number;
  goal: Pick<Goal, "details" | "kind" | "language" | "planRevealedAt" | "replacesGoalId">;
  notice: Awaited<ReturnType<typeof findExamNotice>>;
  ordered: boolean;
  profile: Awaited<ReturnType<typeof findLearningProfileView>>;
  profileState: Awaited<ReturnType<typeof readProfileQuestionState>>;
  view: GoalView;
}) {
  const stepOptions = {
    goal: {
      dateProblem: dateProblem?.kind ?? null,
      daysUnknown: notice.daysUnknown || (ordered && notice.fromMaterial),
      details,
      hasUnpickedChoice: notice.hasUnpickedChoice,
      hasUnpickedRequiredChoice: notice.hasUnpickedRequiredChoice,
      kind: goal.kind,
      planRevealed: goal.planRevealedAt !== null,
      replacesGoalId: goal.replacesGoalId,
      targetDate: view.targetDate,
    },
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    profileSteps: getStateProfileSteps({ goal, state: profileState }),
  };

  const publicDate =
    notice.fromMaterial || bookedExam ? null : (notice.examDays?.days[0] ?? notice.examDate);

  return ordered
    ? getPathOnboardingSteps({ ...stepOptions, publicDate })
    : getOnboardingSteps(stepOptions);
}

/** Requires ownership; uncached so every answer immediately changes the remaining screens. */
async function readOnboarding({
  goalId,
  locale = "en",
  ordered = false,
}: {
  goalId: string;
  locale?: SupportedLocale;
  ordered?: boolean;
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

  const [profile, activeGoalId, goalIds, notice, planReadiness, firstLesson, warmUp, profileState] =
    await Promise.all([
      findLearningProfileView({
        knownProfile: readLearningProfile(userId),
        readRecentCountries,
        userId,
      }),
      findActiveGoalId(userId),
      findOnboardingGoalIds(goal),
      findExamNotice({ details, goal, goalDate, today }),
      readPlanReadiness({ goalId: goal.id, userId }),
      readGoalOpening({ lessonId: goal.openingLessonId, userId }),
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
    ordered,
    profile,
    profileState,
    view,
  });

  const courseStart = readCourseStart(details);

  const [placement, libraryCourse] = await Promise.all([
    readOnboardingPlacement({
      goal,
      requested: details.placementRequested === true,
      steps: plannedSteps,
    }),
    courseStart
      ? null
      : findLibraryCourse({
          goal,
          steps: plannedSteps,
          subject:
            typeof details.subject === "string" && details.subject ? details.subject : goal.title,
        }),
  ]);

  const steps = plannedSteps.filter((step) => step !== "placement" || placement !== null);

  const routine = toOnboardingRoutine({
    bookedExam,
    courseStart,
    details,
    goal,
    goalDate: view.targetDate,
    goalIds,
    notice,
    ordered,
    profileState,
    today,
  });

  return {
    onboarding: {
      bookedExam,
      contentCountry: {
        defaultCountry: goal.kind === "exam" ? null : view.languageCountry,
        suggested: view.suggested,
      },
      dateProblem: ordered && dateProblem?.kind !== "noSitting" ? null : dateProblem,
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
      ...routine,
      warmUp,
    },
    status: "ready",
  };
}

type OnboardingRequest = Omit<Parameters<typeof readOnboarding>[0], "ordered">;

export type PathOnboardingView = Omit<
  OnboardingView,
  | "decidesWhatFollows"
  | "goal"
  | "recommendedMinutes"
  | "startsOnRecommended"
  | "steps"
  | "timeChoices"
> & { decidesWhatFollows: PathOnboardingStep[]; goal: GoalPathView; steps: PathOnboardingStep[] };

export function getOnboarding(input: OnboardingRequest): Promise<OnboardingResult> {
  return readOnboarding(input);
}

export async function getPathOnboarding(
  input: OnboardingRequest,
): Promise<
  { onboarding: PathOnboardingView; status: "ready" } | { status: "notFound" | "unauthorized" }
> {
  const result = await readOnboarding({ ...input, ordered: true });

  if (result.status !== "ready") {
    return result;
  }

  const {
    goal,
    recommendedMinutes: _recommendedMinutes,
    startsOnRecommended: _startsOnRecommended,
    timeChoices: _timeChoices,
    ...onboarding
  } = result.onboarding;

  return {
    onboarding: {
      ...onboarding,
      decidesWhatFollows: onboarding.decidesWhatFollows.filter((step) => step !== "schedule"),
      goal: toGoalPathView(goal),
      steps: onboarding.steps.filter((step) => step !== "schedule"),
    },
    status: "ready",
  };
}
