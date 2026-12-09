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
import { loadGoalMissions } from "../../sessions/missions/goal-missions";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { type GoalNext } from "../../sets/set-contract";
import { getSession } from "../../users/get-session";
import { findWaitingGoals } from "../../view-models/onboarding/_utils/waiting-goals";
import { getAnswerTimeZone } from "../_utils/owned-goal";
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

function toSummaryNext(next: GoalNext | null): LearnerSummaryNext | null {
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

async function loadSummaryNext({ goal, now }: { goal: Goal | null; now: Date }) {
  if (goal?.status !== "active") {
    return { missions: [], next: null };
  }

  const next = await loadGoalNext({ goal, now });
  const missions = next ? await loadGoalMissions({ goal, next, now }) : [];

  return { missions, next: toSummaryNext(next) };
}

/** Returns null without a session; reads only saved state and never creates, settles, or re-plans a day. */
export async function getLearnerSummary(): Promise<LearnerSummary | null> {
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

  const user = await prisma.user.findUnique({
    select: { analyticsDisabled: true, image: true, name: true, username: true },
    where: { id: userId },
  });

  if (!user) {
    return null;
  }

  const now = await getRequestInstant();

  const [profile, goals, subscription, phaseFacts, facts, courseStarts, scripts] =
    await Promise.all([
      readLearningProfile(userId),
      prisma.goal.findMany({ orderBy: { createdAt: "asc" }, where: { userId } }),
      isAnonymous ? null : getActiveSubscription(),
      loadPlanPhaseFacts({ userId }),
      loadLearnerFacts(userId),
      getCourseGoalIds(prisma, userId),
      readReadingScripts(userId),
    ]);

  const activeGoal = findActiveGoal({ activeGoalId: profile?.activeGoalId, goals });
  const activeGoalId = activeGoal ? activeGoal.id : null;
  const timeZone = getAnswerTimeZone({ goal: activeGoal });
  const localDate = getDateInTimeZone({ date: now, timeZone });
  const countries = await loadGoalCountryViews({ goals, profile, readRecentCountries });

  const listed = await toSummaryGoals({
    activeGoalId,
    countries,
    courseStarts,
    now,
    phaseFacts,
    scripts,
  });

  const current = listed.find((goal) => goal.isActive) ?? null;
  const phaseChallengesRequired = activeGoal?.kind !== "language" || subscription !== null;
  const tier = getTier({ isAnonymous, subscription });

  const [{ missions, next }, ready, waitingGoals] = await Promise.all([
    loadSummaryNext({ goal: activeGoal, now }),
    activeGoal ? countReadyMistakes({ goalId: activeGoal.id, userId }) : 0,
    findWaitingGoals({ goals, tier, today: toIsoDate(localDate), userId }),
  ]);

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
    missions: countMissions(missions),
    next,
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
