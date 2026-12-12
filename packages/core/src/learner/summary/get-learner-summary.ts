import "server-only";
import { type Goal, type Subscription, prisma } from "@zoonk/db";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getActiveSubscription } from "../../auth/subscription";
import {
  COURSE_LIST_CACHE_TAG,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getSavedLessonsCacheTag,
  getUserProgressCacheTag,
  getUserSessionCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { getCourseGoalIds } from "../../goals/_utils/find-course-goal";
import { loadGoalCountryViews } from "../../goals/_utils/goal-country-views";
import {
  type PlanPhaseFacts,
  getCurrentPhaseFromFacts,
  loadPlanPhaseFacts,
} from "../../goals/_utils/plan-phase-facts";
import { countReadyMistakes } from "../../mistakes/mistake-availability";
import { toIsoDate } from "../../plans/path/plan-date";
import { countMissions } from "../../sessions/missions";
import { toGoalMissions } from "../../sessions/missions/goal-missions";
import { type GoalAgenda } from "../../sets/set-contract";
import { getSession } from "../../users/get-session";
import { findWaitingGoals } from "../../view-models/onboarding/_utils/waiting-goals";
import { getStudyTimeZone } from "../_utils/goal-time-zone";
import { getAnswerTimeZone } from "../_utils/owned-goal";
import { readGoalMissionPicks, readGoalStops } from "../facts/goal-next";
import { readLearningProfile } from "../facts/learning-profile";
import { readReadingScripts } from "../facts/reading-scripts";
import { readRecentCountries } from "../facts/recent-countries";
import { getRequestInstant } from "../facts/request-instant";
import { loadLearnerFacts } from "./_utils/load-learner-facts";
import { toSummaryGoals } from "./_utils/summary-goals";
import { getPlaces } from "./_utils/summary-places";
import { getNextChangeAt, getSummaryProgress } from "./_utils/summary-progress";
import {
  type LearnerSummary,
  type LearnerSummaryGoal,
  type LearnerSummaryNext,
  type LearnerTier,
} from "./learner-summary-contract";

function findActiveGoal({
  activeGoalId,
  goals,
}: {
  activeGoalId: string | null | undefined;
  goals: readonly Goal[];
}): Goal | null {
  if (activeGoalId) {
    return goals.find((goal) => goal.id === activeGoalId) ?? null;
  }

  return goals.find((goal) => goal.status === "active") ?? null;
}

function getSavedTimeZone(goal: Goal | null): string | null {
  return goal?.timezone && isValidTimeZone(goal.timezone) ? goal.timezone : null;
}

function getTier({
  isAnonymous,
  subscription,
}: {
  isAnonymous: boolean;
  subscription: Subscription | null;
}): LearnerTier {
  if (isAnonymous) {
    return "guest";
  }

  return subscription ? "plus" : "free";
}

function getAnalyticsGoal({
  goal,
  phaseChallengesRequired,
  phaseFacts,
}: {
  goal: LearnerSummaryGoal | null;
  phaseChallengesRequired: boolean;
  phaseFacts: readonly PlanPhaseFacts[];
}): LearnerSummary["analytics"]["goal"] {
  if (!goal) {
    return null;
  }

  const facts = phaseFacts.find((plan) => plan.goalId === goal.id);
  const phase = facts ? getCurrentPhaseFromFacts({ facts, phaseChallengesRequired }) : null;

  return { kind: goal.kind, phase };
}

function toSummaryNext(next: GoalAgenda | null): LearnerSummaryNext | null {
  if (next?.status !== "set") {
    return null;
  }

  const { nextKey, review, set } = next;
  const stop = review?.key === nextKey ? review : set.stops.find(({ key }) => key === nextKey);

  return stop
    ? {
        key: stop.key,
        kind: stop.kind,
        minutes: stop.minutes,
        number: stop.number,
        setId: set.id,
        title: stop.title,
      }
    : null;
}

async function loadSummaryDay({ goal, timeZone }: { goal: Goal | null; timeZone: string }) {
  if (goal?.status !== "active") {
    return { missions: [], next: null };
  }

  const [picks, next] = await Promise.all([
    readGoalMissionPicks(goal.userId, goal.id, timeZone),
    readGoalStops(goal.userId, goal.id, timeZone),
  ]);

  return {
    missions: next ? toGoalMissions({ goalId: goal.id, next, picks }) : [],
    next: toSummaryNext(next),
  };
}

async function loadSummaryGoals({
  activeGoalId,
  goals,
  now,
  profile,
  userId,
}: {
  activeGoalId: string | null;
  goals: Goal[];
  now: Date;
  profile: Awaited<ReturnType<typeof readLearningProfile>>;
  userId: string;
}) {
  const [phaseFacts, courseStarts, scripts, countries] = await Promise.all([
    loadPlanPhaseFacts({ userId }),
    getCourseGoalIds(prisma, userId),
    readReadingScripts(userId),
    loadGoalCountryViews({ goals, profile, readRecentCountries }),
  ]);

  const listed = await toSummaryGoals({
    activeGoalId,
    countries,
    courseStarts,
    now,
    phaseFacts,
    scripts,
  });

  return { listed, phaseFacts };
}

/** Returns null without a session; reads only saved state and never creates, settles, or re-plans a day. */
export async function getLearnerSummary(deviceZone?: string): Promise<LearnerSummary | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;
  const isAnonymous = Boolean(session.user.isAnonymous);

  cacheTag(
    COURSE_LIST_CACHE_TAG,
    getUserSessionCacheTag(userId),
    getGoalsCacheTag(userId),
    getSavedLessonsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
    getUserProgressCacheTag(userId),
    getLearnerModelCacheTag(userId),
  );

  const [user, now, profile, goals] = await Promise.all([
    prisma.user.findUnique({
      select: { analyticsDisabled: true, image: true, name: true, username: true },
      where: { id: userId },
    }),
    getRequestInstant(),
    readLearningProfile(userId),
    prisma.goal.findMany({ orderBy: { createdAt: "asc" }, where: { userId } }),
  ]);

  if (!user) {
    return null;
  }

  const activeGoal = findActiveGoal({ activeGoalId: profile?.activeGoalId, goals });
  const activeGoalId = activeGoal ? activeGoal.id : null;
  const timeZone = await getStudyTimeZone({ goal: activeGoal, now, timeZone: deviceZone });
  const localDate = getDateInTimeZone({ date: now, timeZone });

  const [subscription, facts, { listed, phaseFacts }, day, ready] = await Promise.all([
    isAnonymous ? null : getActiveSubscription(),
    loadLearnerFacts(userId, toIsoDate(localDate)),
    loadSummaryGoals({ activeGoalId, goals, now, profile, userId }),
    loadSummaryDay({ goal: activeGoal, timeZone }),
    activeGoal ? countReadyMistakes({ goalId: activeGoal.id, userId }) : 0,
  ]);

  const tier = getTier({ isAnonymous, subscription });
  const waitingGoals = await findWaitingGoals({ goals, tier, today: toIsoDate(localDate), userId });
  const current = listed.find((goal) => goal.isActive) ?? null;
  const phaseChallengesRequired = activeGoal?.kind !== "language" || subscription !== null;

  return {
    // Better Auth's retained session fields may lag edits from another device for an hour.
    account: { email: session.user.email, image: user.image, name: user.name },
    activeGoalId,
    analytics: {
      disabled: user.analyticsDisabled,
      goal: getAnalyticsGoal({ goal: current, phaseChallengesRequired, phaseFacts }),
      plan: subscription?.plan ?? "free",
      shareUsageData: profile?.shareUsageData ?? null,
      username: user.username,
    },
    ...getSummaryProgress({ facts, localDate, profile, timeZone }),
    day: activeGoal ? { goalId: activeGoal.id, localDate: toIsoDate(localDate) } : null,
    goals: listed,
    homeCountry: profile?.homeCountry ?? null,
    identity: {
      expiresAt: session.session.expiresAt.getTime(),
      isAnonymous,
      signedInAt: session.session.createdAt.getTime(),
      userId,
    },
    missions: countMissions(day.missions),
    next: day.next,
    nextChangeAt: getNextChangeAt({
      deadlineTimeZones: goals
        .filter((goal) => listed.some(({ daysLeft, id }) => id === goal.id && daysLeft !== null))
        .map((goal) => getAnswerTimeZone({ goal })),
      localDate,
      now,
      sessionExpiresAt: session.session.expiresAt,
      subscription,
      timeZone,
    }),
    places: getPlaces({ activeGoal, facts, goal: current, readyMistakes: ready }),
    readAt: now.getTime(),
    tier,
    timeZone: getSavedTimeZone(activeGoal),
    waitingGoals,
  };
}
