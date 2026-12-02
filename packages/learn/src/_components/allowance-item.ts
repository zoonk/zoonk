import {
  type AllowanceItem,
  type Allowance as LearnerAllowance,
  getReachedCap,
} from "@zoonk/core/entitlements/contract";
import { type HelpLimit } from "./help-limit-notice";
import { type Allowance } from "./limit-row";

type Caps = Pick<
  AllowanceItem,
  | "dailyLimit"
  | "remaining"
  | "rollingLimit"
  | "totalLimit"
  | "usedLast30Days"
  | "usedToday"
  | "usedTotal"
>;

/** A limit shows from this many left, before the learner runs out. */
export const SHOWS_FROM = 3;

/** The cap that runs out first, as cells: how many it gives and how many are left. */
export function toAllowance(item: Caps): Allowance | null {
  const caps = [
    { limit: item.dailyLimit, used: item.usedToday },
    { limit: item.rollingLimit, used: item.usedLast30Days },
    { limit: item.totalLimit, used: item.usedTotal },
  ].flatMap(({ limit, used }) =>
    limit === null ? [] : [{ left: Math.max(0, limit - used), total: limit }],
  );

  const [binding] = caps.toSorted((one, other) => one.left - other.left);

  return binding ?? null;
}

/** A free learner's allowance of one kind, once few enough are left to plan around. */
export function findShownAllowance({
  allowance,
  kind,
}: {
  allowance: Pick<LearnerAllowance, "items" | "tier"> | null | undefined;
  kind: AllowanceItem["kind"];
}): { allowance: Allowance; limit: HelpLimit | null } | null {
  const item = allowance?.items.find((entry) => entry.kind === kind);

  if (!allowance || allowance.tier !== "free" || !item || item.remaining === null) {
    return null;
  }

  const cells = toAllowance(item);

  if (!cells || item.remaining > SHOWS_FROM) {
    return null;
  }

  const reached = getReachedCap({ allowance, kind });

  return {
    allowance: { left: item.remaining, total: cells.total },
    limit: reached && toHelpLimit(reached),
  };
}

function toHelpLimit(reached: NonNullable<ReturnType<typeof getReachedCap>>): HelpLimit {
  if (reached.period === "rolling30Days") {
    return {
      availableAt: reached.availableAt?.toISOString() ?? null,
      period: "rolling30Days",
      status: "limitReached",
      tier: reached.tier,
    };
  }

  return { period: reached.period, status: "limitReached", tier: reached.tier };
}
