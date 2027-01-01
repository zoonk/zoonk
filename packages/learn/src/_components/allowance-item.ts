import {
  ALLOWANCE_SHOWS_FROM,
  type AllowanceItem,
  type Allowance as LearnerAllowance,
  getReachedCap,
} from "@zoonk/core/entitlements/contract";
import { toHelpLimit } from "./comes-back-words";
import { type HelpLimit } from "./help-limit-notice";
import { type Allowance } from "./limit-row";

/** The cap that runs out first, as cells: how many it gives and how many are left. */
function toAllowance(item: AllowanceItem): Allowance | null {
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

/** A free learner's allowance of one kind, once few enough are left to plan around, and a guest's with `guests`. */
export function findShownAllowance({
  allowance,
  guests = false,
  kind,
}: {
  allowance: Pick<LearnerAllowance, "items" | "tier"> | null | undefined;
  guests?: boolean;
  kind: AllowanceItem["kind"];
}): { allowance: Allowance; limit: HelpLimit | null } | null {
  const item = allowance?.items.find((entry) => entry.kind === kind);

  if (!allowance || !item || item.remaining === null) {
    return null;
  }

  if (allowance.tier !== "free" && !(guests && allowance.tier === "guest")) {
    return null;
  }

  const cells = toAllowance(item);

  if (!cells || item.remaining > ALLOWANCE_SHOWS_FROM) {
    return null;
  }

  const reached = getReachedCap({ allowance, kind });

  return {
    allowance: { left: item.remaining, total: cells.total },
    limit: reached && toHelpLimit({ ...reached, availableAt: reached.availableAt?.toISOString() }),
  };
}
