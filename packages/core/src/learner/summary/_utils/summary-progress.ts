import { type Subscription, type UserLearningProfile } from "@zoonk/db";
import { calculateBeltLevel } from "@zoonk/utils/belt-level";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getUsageResets } from "../../../entitlements/_utils/usage-periods";
import { resolveProfileBuddy } from "../../../profile/default-buddy";
import { projectPersistedEnergy } from "../../../progress/energy";
import { isLearningDay } from "../../../progress/progress-metrics";
import { hasUserLearningProgress } from "../../../progress/user-progress";
import { getNextMidnight } from "../../_utils/local-time";
import { type LearnerSummary } from "../learner-summary-contract";
import { type LearnerFacts } from "./load-learner-facts";

export function getSummaryProgress({
  facts,
  localDate,
  profile,
  timeZone,
}: {
  facts: LearnerFacts;
  /** The learner's day, as a UTC-midnight label. */
  localDate: Date;
  profile: UserLearningProfile | null;
  timeZone: string;
}): Pick<LearnerSummary, "buddy" | "level"> {
  const { currentEnergy, lastActiveAt, totalBrainPower } = facts;

  const progress =
    currentEnergy !== null && lastActiveAt !== null && totalBrainPower !== null
      ? { currentEnergy, lastActiveAt, totalBrainPower }
      : null;

  const learned = hasUserLearningProgress(progress) ? progress : null;
  const belt = learned ? calculateBeltLevel(Number(learned.totalBrainPower)) : null;
  const studiedToday = isLearningDay(facts);

  const energy = learned
    ? projectPersistedEnergy({ persistedEnergy: learned, targetDate: localDate, timeZone })
        .currentEnergy
    : null;

  const { glasses, kind, name } = resolveProfileBuddy(profile);

  return {
    buddy: { beltColor: belt?.color ?? "white", energy, glasses, kind, name, studiedToday },
    level: belt ? { color: belt.color, level: belt.level } : null,
  };
}

function getSubscriptionChanges(subscription: Subscription | null): Date[] {
  if (!subscription) {
    return [];
  }

  return [subscription.trialEnd, subscription.periodEnd, subscription.cancelAt].filter(
    (date): date is Date => date !== null,
  );
}

export function getNextChangeAt({
  companyReturns,
  deadlineTimeZones,
  localDate,
  now,
  sessionExpiresAt,
  subscription,
  timeZone,
}: {
  /** Epoch milliseconds when companies pay for lessons again. */
  companyReturns: readonly number[];
  deadlineTimeZones: readonly string[];
  localDate: Date;
  now: Date;
  sessionExpiresAt: Date;
  subscription: Subscription | null;
  timeZone: string;
}): number {
  const midnight = getNextMidnight({ localDate, timeZone });

  const deadlineMidnights = deadlineTimeZones.map((zone) =>
    getNextMidnight({
      localDate: getDateInTimeZone({ date: now, timeZone: zone }),
      timeZone: zone,
    }),
  );

  const allowanceResets = getUsageResets(now).day;

  const times = [
    midnight,
    allowanceResets,
    sessionExpiresAt,
    ...deadlineMidnights,
    ...getSubscriptionChanges(subscription),
  ]
    .filter((date): date is Date => date !== null)
    .map((date) => date.getTime());

  return Math.min(...[...times, ...companyReturns].filter((time) => time > now.getTime()));
}
