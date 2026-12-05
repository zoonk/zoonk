import { type AllowanceItem } from "@zoonk/core/entitlements/contract";
import { describe, expect, it } from "vitest";
import { findShownAllowance } from "./allowance-item";

function item(overrides: Partial<AllowanceItem>): AllowanceItem {
  return {
    availableAt: null,
    dailyLimit: null,
    fairUseDailyLimit: null,
    kind: "upload",
    remaining: null,
    rollingLimit: null,
    totalLimit: null,
    usedLast30Days: 0,
    usedToday: 0,
    usedTotal: 0,
    ...overrides,
  };
}

function free(overrides: Partial<AllowanceItem>) {
  return { items: [item(overrides)], tier: "free" as const };
}

describe(findShownAllowance, () => {
  it("stays hidden while more than three are left", () => {
    expect(
      findShownAllowance({
        allowance: free({ remaining: 7, rollingLimit: 10, usedLast30Days: 3 }),
        kind: "upload",
      }),
    ).toBeNull();
  });

  it("draws the cap that runs out first", () => {
    expect(
      findShownAllowance({
        allowance: free({
          dailyLimit: 3,
          remaining: 1,
          rollingLimit: 10,
          usedLast30Days: 9,
          usedToday: 1,
        }),
        kind: "upload",
      }),
    ).toStrictEqual({ allowance: { left: 1, total: 10 }, limit: null });
  });

  it("has nothing to draw without a cap", () => {
    expect(findShownAllowance({ allowance: free({ remaining: 2 }), kind: "upload" })).toBeNull();
  });

  it("draws what's left from three left, with no limit yet", () => {
    expect(
      findShownAllowance({
        allowance: free({ dailyLimit: 3, remaining: 2, usedToday: 1 }),
        kind: "upload",
      }),
    ).toStrictEqual({ allowance: { left: 2, total: 3 }, limit: null });
  });

  it("carries the limit once none are left", () => {
    const shown = findShownAllowance({
      allowance: free({ dailyLimit: 3, remaining: 0, usedToday: 3 }),
      kind: "upload",
    });

    expect(shown?.allowance).toStrictEqual({ left: 0, total: 3 });
    expect(shown?.limit).not.toBeNull();
  });

  it("never shows for a subscriber", () => {
    expect(
      findShownAllowance({
        allowance: { items: [item({ dailyLimit: 3, remaining: 0, usedToday: 3 })], tier: "plus" },
        kind: "upload",
      }),
    ).toBeNull();
  });
});
