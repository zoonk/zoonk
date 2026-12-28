import "server-only";
import { db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import {
  USAGE_DATA_COOKIE,
  getUsageDataChoice,
  parseUsageDataCookie,
} from "@zoonk/utils/usage-data";
import { cookies } from "next/headers";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { loadPlanNextFacts } from "../goals/_utils/plan-next-facts";
import { isAutomatedTestCall } from "./automated-test-request";
import { type ServerAnalyticsEvent } from "./events";
import { getRequestPlatform } from "./request-platform";
import { trackServerEvent } from "./server";
import {
  type AnalyticsPlatform,
  type SharedEventProperties,
  buildSharedEventProperties,
} from "./shared-properties";

type LearnerEventsInput = {
  events: readonly ServerAnalyticsEvent[];
  /** The goal the events are about; the learner's active goal when omitted. */
  goalId?: string | null;
  /** The interface language when the sender knows it; the goal's language otherwise. */
  locale?: string | null;
  /** Defaults to the request platform; workflows must pass the run's platform, or null without a client. */
  platform?: AnalyticsPlatform | null;
  userId: string;
};

async function loadEventGoal({ goalId, userId }: { goalId: string; userId: string }) {
  const goal = await db.query.goals.findFirst({
    columns: { kind: true, language: true },
    where: { id: goalId, userId },
    with: { plan: { columns: { id: true } } },
  });

  if (!goal?.plan) {
    return goal && { kind: goal.kind, language: goal.language, stage: null };
  }

  const [facts] = await loadPlanNextFacts({ planIds: [goal.plan.id] });

  return { kind: goal.kind, language: goal.language, stage: facts?.stage ?? null };
}

async function loadLearner({ goalId, userId }: Pick<LearnerEventsInput, "goalId" | "userId">) {
  const [user, eventGoalId] = await Promise.all([
    db.query.users.findFirst({
      columns: { analyticsDisabled: true, isAnonymous: true },
      where: { id: userId },
      with: { learningProfile: { columns: { shareUsageData: true } } },
    }),
    goalId ?? findActiveGoalId(userId),
  ]);

  if (!user) {
    return null;
  }

  const goal = eventGoalId ? await loadEventGoal({ goalId: eventGoalId, userId }) : null;

  return {
    analyticsDisabled: user.analyticsDisabled,
    goal,
    isAnonymous: user.isAnonymous,
    shareUsageData: user.learningProfile?.shareUsageData ?? null,
  };
}

function toSharedProperties({
  learner,
  locale,
  platform,
}: {
  learner: NonNullable<Awaited<ReturnType<typeof loadLearner>>>;
  locale?: string | null;
  platform: AnalyticsPlatform | null;
}): SharedEventProperties {
  const { goal } = learner;

  return buildSharedEventProperties({
    goal: goal ? { kind: goal.kind, stage: goal.stage } : null,
    isGuest: learner.isAnonymous,
    locale: locale ?? goal?.language ?? null,
    platform,
  });
}

/** A web request carries the browser's choice, which may not have reached the account yet. */
async function readRequestUsageDataCookie(): Promise<boolean | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Outside a request (a workflow, a sweep) there are no cookies, and the account's choice decides.
  const { data: cookieStore } = await safeAsync(() => cookies());
  return parseUsageDataCookie(cookieStore?.get(USAGE_DATA_COOKIE)?.value);
}

/**
 * Sends nothing once the learner turns usage data off, on their account or in the browser sending
 * the request, or when a test device sends it, since the account signed in there can be anyone's.
 * Lookup and analytics failures never fail the caller.
 */
export async function trackLearnerEvents({
  events,
  goalId,
  locale,
  platform,
  userId,
}: LearnerEventsInput): Promise<void> {
  if (events.length === 0) {
    return;
  }

  await safeAsync(async () => {
    if (await isAutomatedTestCall()) {
      return;
    }

    const fromRequest = platform === undefined;

    const [learner, eventPlatform, browser] = await Promise.all([
      loadLearner({ goalId, userId }),
      fromRequest ? getRequestPlatform() : platform,
      fromRequest ? readRequestUsageDataCookie() : null,
    ]);

    if (!learner || getUsageDataChoice({ account: learner.shareUsageData, browser }) === false) {
      return;
    }

    const shared = toSharedProperties({ learner, locale, platform: eventPlatform });

    await Promise.all(
      events.map((event) =>
        trackServerEvent({
          ...event,
          distinctId: userId,
          person: { analyticsDisabled: learner.analyticsDisabled },
          shared,
        }),
      ),
    );
  });
}
