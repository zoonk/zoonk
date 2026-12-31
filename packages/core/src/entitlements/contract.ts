import { type UsageKind } from "@zoonk/db";

export type EntitlementTier = "free" | "guest" | "plus";

export const USAGE_PERIODS = ["day", "rolling30Days", "total"] as const;

export type UsagePeriod = (typeof USAGE_PERIODS)[number];

type AllowanceResource =
  | UsageKind
  | "activeGoals"
  | "aiSpend"
  | "callSeconds"
  | "chapterLessons"
  | "lessonPreparation"
  | "generatedLessons";

export type AllowanceLimit = {
  availableAt?: Date | null;
  limit: number;
  period: UsagePeriod;
  resource: AllowanceResource;
  tier: EntitlementTier;
};

/** slowDown retries after retryAfterSeconds; limitReached waits for a cap reset. signUpRequired moves guest work into an account. */
export type UsageDecision =
  | {
      /** What a company set aside for this use, which its calls carry so the company pays them. */
      holdId?: string;
      status: "allowed";
    }
  | { limit: AllowanceLimit; status: "limitReached" }
  | { retryAfterSeconds: number; status: "slowDown" }
  | { status: "signUpRequired" }
  | { status: "unauthorized" };

export type RefusedUsage = Exclude<UsageDecision, { status: "allowed" | "unauthorized" }>;

const REFUSED_USAGE_STATUSES: ReadonlySet<string> = new Set<RefusedUsage["status"]>([
  "limitReached",
  "signUpRequired",
  "slowDown",
]);

export function isRefusedUsage<TResult extends { status: string }>(
  result: TResult,
): result is Extract<TResult, { status: RefusedUsage["status"] }> {
  return REFUSED_USAGE_STATUSES.has(result.status);
}

/** A limit shows from this many uses left, before the learner runs out. */
export const ALLOWANCE_SHOWS_FROM = 3;

type AllowanceItemBase = {
  dailyLimit: number | null;
  /** Above this many uses a day, new uses are spaced out instead of blocked. */
  fairUseDailyLimit: number | null;
  /** Uses left before a hard cap, or null when the plan only has fair use. */
  remaining: number | null;
  totalLimit: number | null;
  usedToday: number;
  usedTotal: number;
};

export type AllowanceItem = AllowanceItemBase & {
  availableAt: Date | null;
  kind: UsageKind;
  rollingLimit: number | null;
  usedLast30Days: number;
};

export type Allowance = {
  activeGoals: { limit: number | null; used: number };
  examPrep: { includesMockExams: boolean };
  /** A guest's newly generated lessons; null for accounts. */
  generatedLessons: { limit: number; used: number } | null;
  items: AllowanceItem[];
  resets: { day: Date };
  tier: EntitlementTier;
  /** With no lessons left, the last one started outside their goals and not finished: it goes on without another start. */
  unfinishedLesson: { id: string; share: number; title: string } | null;
};

function isUsedUp(limit: number | null, used: number): boolean {
  return limit !== null && used >= limit;
}

/** Returns null while capacity remains or only fair use applies; checks lifetime, rolling, then daily caps. */
export function getReachedCap({
  allowance,
  kind,
}: {
  allowance: Pick<Allowance, "items" | "tier">;
  kind: UsageKind;
}): {
  availableAt?: Date | null;
  period: UsagePeriod;
  status: "limitReached";
  tier: EntitlementTier;
} | null {
  const item = allowance.items.find((entry) => entry.kind === kind);

  if (!item || item.remaining === null || item.remaining > 0) {
    return null;
  }

  const period = [
    isUsedUp(item.totalLimit, item.usedTotal) && ("total" as const),
    (item.availableAt !== null || isUsedUp(item.rollingLimit, item.usedLast30Days)) &&
      ("rolling30Days" as const),
  ].find((value) => value !== false);

  return {
    ...(period === "rolling30Days" && { availableAt: item.availableAt }),
    period: period ?? "day",
    status: "limitReached",
    tier: allowance.tier,
  };
}
