import { USAGE_KINDS, type UsageKind } from "@zoonk/db";
import {
  ALLOWANCE_SHOWS_FROM,
  type Allowance,
  type AllowanceItem,
  type EntitlementTier,
} from "../contract";
import { getActiveGoalLimit, getExamPrepAccess, getUsageRule } from "../limits";
import { getUsageAvailableAt } from "./rolling-usage";
import { type UsageTotals, getUsageCounts } from "./usage-counts";
import { getUsageResets } from "./usage-periods";

type Usage = { day: number; rolling: number; total: number };

type PlanAllowance = Omit<Allowance, "unfinishedLesson">;

function getRemaining({
  item,
  usage,
}: {
  item: { dailyLimit: number | null; rollingLimit: number | null; totalLimit: number | null };
  usage: Usage;
}) {
  const left = [
    item.dailyLimit === null ? null : item.dailyLimit - usage.day,
    item.rollingLimit === null ? null : item.rollingLimit - usage.rolling,
    item.totalLimit === null ? null : item.totalLimit - usage.total,
  ].filter((value) => value !== null);

  return left.length === 0 ? null : Math.max(0, Math.min(...left));
}

function getItemUsage(kind: UsageKind, used: ReturnType<typeof getUsageCounts>): Usage {
  if (kind === "conversation") {
    return { day: used.secondsToday, rolling: used.secondsLast30Days, total: used.total };
  }

  return {
    day: used.day,
    rolling: kind === "lessonStart" ? used.lessonStarts.count : used.usedLast30Days,
    total: used.total,
  };
}

function toAllowanceItem({
  kind,
  now,
  tier,
  totals,
}: {
  kind: UsageKind;
  now: Date;
  tier: EntitlementTier;
  totals: UsageTotals;
}): AllowanceItem {
  const rule = getUsageRule({ kind, tier });
  const used = getUsageCounts(totals, kind);
  const usage = getItemUsage(kind, used);

  const common = {
    dailyLimit: (kind === "conversation" ? rule.daySeconds : rule.day) ?? null,
    fairUseDailyLimit: rule.fairUseDay ?? null,
    rollingLimit: rule.rolling30Days ?? null,
    totalLimit: rule.total ?? null,
    usedLast30Days: usage.rolling,
    usedToday: usage.day,
    usedTotal: usage.total,
  };

  const remaining = getRemaining({ item: common, usage });
  const availableAt = getUsageAvailableAt({ counts: used, kind, now, tier });

  return {
    ...common,
    availableAt,
    kind,
    remaining: kind === "conversation" && availableAt ? 0 : remaining,
  };
}

/** `unpaid` is what a company that pays for them leaves out: calls and mock exams. */
export function toAllowance({
  now,
  tier,
  totals,
  unpaid = { tier, totals },
}: {
  now: Date;
  unpaid?: { tier: EntitlementTier; totals: UsageTotals };
  tier: EntitlementTier;
  totals: UsageTotals;
}): PlanAllowance {
  const generatedLimit = getUsageRule({ kind: "lessonStart", tier }).generatedTotal;

  return {
    activeGoals: { limit: getActiveGoalLimit(tier), used: totals.activeGoals },
    examPrep: getExamPrepAccess(unpaid.tier),
    generatedLessons:
      generatedLimit === undefined
        ? null
        : { limit: generatedLimit, used: totals.kinds.get("lessonStart")?.generatedTotal ?? 0 },
    items: Object.values(USAGE_KINDS).map((kind) =>
      toAllowanceItem({ kind, now, ...(kind === "conversation" ? unpaid : { tier, totals }) }),
    ),
    resets: getUsageResets(now),
    tier,
  };
}

function toShownItem(item: AllowanceItem): AllowanceItem {
  if (item.remaining !== null && item.remaining <= ALLOWANCE_SHOWS_FROM) {
    return item;
  }

  const unused = { day: 0, rolling: 0, total: 0 };

  return {
    ...item,
    availableAt: null,
    remaining: getRemaining({ item, usage: unused }),
    usedLast30Days: unused.rolling,
    usedToday: unused.day,
    usedTotal: unused.total,
  };
}

/** Reads as unused until a limit is close enough for a screen to show it. */
export function toShownAllowance(allowance: PlanAllowance): PlanAllowance {
  const { activeGoals, generatedLessons, items } = allowance;
  const isFull = activeGoals.limit !== null && activeGoals.used >= activeGoals.limit;

  return {
    ...allowance,
    activeGoals: isFull ? activeGoals : { ...activeGoals, used: 0 },
    generatedLessons: generatedLessons && { ...generatedLessons, used: 0 },
    items: items.map((item) => toShownItem(item)),
  };
}
