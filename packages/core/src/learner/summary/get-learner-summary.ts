import "server-only";
import { type Goal, prisma } from "@zoonk/db";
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
import { currentGoal } from "../../goals/_utils/current-goal";
import { getCourseGoalIds } from "../../goals/_utils/find-course-goal";
import { loadGoalCountryViews } from "../../goals/_utils/goal-country-views";
import { type PlanNextFacts, loadPlanNextFacts } from "../../goals/_utils/plan-next-facts";
import { hasReadyMistakes } from "../../mistakes/mistake-availability";
import { toIsoDate } from "../../plans/path/plan-date";
import { type Plus } from "../../plus/find-plus";
import { countMissions } from "../../sessions/missions";
import { toGoalMissions } from "../../sessions/missions/goal-missions";
import { type GoalAgenda } from "../../stops/goal-next-contract";
import { getLearnerSession } from "../../users/get-session";
import { findWaitingGoals } from "../../view-models/onboarding/_utils/waiting-goals";
import { getStudyTimeZone } from "../_utils/goal-time-zone";
import { getAnswerTimeZone } from "../_utils/owned-goal";
import { readGoalMissionPicks, readGoalStops } from "../facts/goal-next";
import { readLearnerGoals, readLearningProfile, readSelection } from "../facts/learning-profile";
import { readPlus } from "../facts/plus";
import { readReadingScripts } from "../facts/reading-scripts";
import { readRecentCountries } from "../facts/recent-countries";
import { getRequestInstant } from "../facts/request-instant";
import { loadGoalCompanies } from "./_utils/goal-companies";
import { type LearnerFacts, loadLearnerFacts } from "./_utils/load-learner-facts";
import { toSummaryGoals } from "./_utils/summary-goals";
import { getPlaces } from "./_utils/summary-places";
import { getNextChangeAt, getSummaryProgress } from "./_utils/summary-progress";
import {
  type LearnerSummary,
  type LearnerSummaryGoal,
  type LearnerSummaryNext,
  type LearnerTier,
} from "./learner-summary-contract";

function getSavedTimeZone(goal: Goal | null): string | null {
  return goal?.timezone && isValidTimeZone(goal.timezone) ? goal.timezone : null;
}

function getTier({ isAnonymous, plus }: { isAnonymous: boolean; plus: Plus | null }): LearnerTier {
  if (isAnonymous) {
    return "guest";
  }

  return plus ? "plus" : "free";
}

function getAnalyticsGoal({
  goal,
  nextFacts,
}: {
  goal: LearnerSummaryGoal | null;
  nextFacts: readonly PlanNextFacts[];
}): LearnerSummary["analytics"]["goal"] {
  if (!goal) {
    return null;
  }

  return {
    kind: goal.kind,
    stage: nextFacts.find((plan) => plan.goalId === goal.id)?.stage ?? null,
  };
}

function toSummaryNext(next: GoalAgenda | null): LearnerSummaryNext | null {
  if (next?.status !== "study") {
    return null;
  }

  const { block, mistakes, nextKey, review } = next;
  const stop = [mistakes, review, ...block.stops].find((shown) => shown?.key === nextKey);

  return stop
    ? {
        key: stop.key,
        kind: stop.kind,
        minutes: stop.minutes,
        number: stop.number,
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
  const [companies, nextFacts, courseStarts, scripts, countries] = await Promise.all([
    loadGoalCompanies({ goals, now, userId }),
    loadPlanNextFacts({ userId }),
    getCourseGoalIds(prisma, { organizationId: null, userId }),
    readReadingScripts(userId),
    loadGoalCountryViews({ goals, profile, readRecentCountries }),
  ]);

  const listed = await toSummaryGoals({
    activeGoalId,
    companies,
    countries,
    courseStarts,
    nextFacts,
    now,
    scripts,
  });

  return { listed, nextFacts };
}

const NO_PLUS = { plus: null, subscription: null };

/** Whether they have Plus for the goal they're on, and what they bought themselves. */
async function loadPlus({ activeGoalId, userId }: { activeGoalId: string | null; userId: string }) {
  const [plus, subscription] = await Promise.all([
    readPlus(userId, activeGoalId ?? undefined),
    getActiveSubscription(),
  ]);

  return { plus, subscription };
}

const NO_PROGRESS = { currentEnergy: null, lastActiveAt: null, totalBrainPower: null };

/**
 * On a company's site the summary is about that company: levels, Energy and certificates count
 * everything someone learns, and whether they pay Zoonk is theirs to know.
 */
function toSiteFacts(facts: LearnerFacts): LearnerFacts {
  return {
    ...facts,
    ...NO_PROGRESS,
    hasCertificates: false,
    hasCompletedLesson: facts.lessonGoalIds.length > 0,
    lessonsCompleted: 0,
  };
}

/** Returns null without a session; reads only saved state and never creates, settles, or re-plans a day. */
export async function getLearnerSummary(deviceZone?: string): Promise<LearnerSummary | null> {
  "use cache: private";

  const session = await getLearnerSession();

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

  const [user, now, profile, goals, selection] = await Promise.all([
    prisma.user.findUnique({
      select: { analyticsDisabled: true, image: true, name: true, username: true },
      where: { id: userId },
    }),
    getRequestInstant(),
    readLearningProfile(userId),
    readLearnerGoals(session),
    readSelection(session),
  ]);

  if (!user) {
    return null;
  }

  const activeGoal = currentGoal({ activeGoalId: selection, goals });
  const activeGoalId = activeGoal ? activeGoal.id : null;
  const timeZone = await getStudyTimeZone({ goal: activeGoal, now, timeZone: deviceZone });
  const localDate = getDateInTimeZone({ date: now, timeZone });

  const [{ plus, subscription }, everywhere, { listed, nextFacts }, day, mistakes] =
    await Promise.all([
      isAnonymous || session.site ? NO_PLUS : loadPlus({ activeGoalId, userId }),
      loadLearnerFacts(userId, toIsoDate(localDate)),
      loadSummaryGoals({ activeGoalId, goals, now, profile, userId }),
      loadSummaryDay({ goal: activeGoal, timeZone }),
      hasReadyMistakes({ goalId: activeGoal?.id, userId }),
    ]);

  const ownGoalIds = new Set(goals.map((goal) => goal.id));

  const facts = session.site
    ? toSiteFacts({
        ...everywhere,
        lessonGoalIds: everywhere.lessonGoalIds.filter((id) => ownGoalIds.has(id)),
      })
    : everywhere;

  const tier = getTier({ isAnonymous, plus });

  const waitingGoals = session.site
    ? []
    : await findWaitingGoals({ goals, tier, today: toIsoDate(localDate), userId });

  const current = listed.find((goal) => goal.isActive) ?? null;

  return {
    // Better Auth's retained session fields may lag edits from another device for an hour.
    account: { email: session.user.email, image: user.image, name: user.name },
    activeGoalId,
    analytics: {
      disabled: user.analyticsDisabled,
      goal: getAnalyticsGoal({ goal: current, nextFacts }),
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
      companyReturns: listed.flatMap(({ company }) => company?.lessonsBackAt ?? []),
      deadlineTimeZones: goals
        .filter((goal) => listed.some(({ daysLeft, id }) => id === goal.id && daysLeft !== null))
        .map((goal) => getAnswerTimeZone({ goal })),
      localDate,
      now,
      sessionExpiresAt: session.session.expiresAt,
      subscription,
      timeZone,
    }),
    places: getPlaces({ activeGoal, facts, goal: current, mistakes }),
    readAt: now.getTime(),
    soundsEnabled: profile?.soundsEnabled ?? true,
    tier,
    timeZone: getSavedTimeZone(activeGoal),
    waitingGoals,
  };
}
