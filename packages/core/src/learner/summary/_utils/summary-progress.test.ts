import { type Subscription } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { getNextChangeAt } from "./summary-progress";

const NOW = new Date("2026-03-10T12:00:00.000Z");

function appleSubscription({
  periodEnd,
  trialEnd = null,
}: {
  periodEnd: Date;
  trialEnd?: Date | null;
}): Subscription {
  return {
    aiPriceMicros: null,
    billingInterval: "month",
    cancelAt: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    endedAt: null,
    id: "subscription",
    pageOpenedAt: null,
    periodEnd,
    periodStart: new Date(periodEnd.getTime() - 30 * 24 * MS_PER_HOUR),
    plan: "plus",
    provider: "apple",
    providerAcknowledged: null,
    providerEnvironment: "Production",
    providerEventId: null,
    providerProductId: "plus.monthly",
    providerSignedAt: null,
    providerSubscriptionId: "original-transaction",
    providerTransactionId: null,
    referenceId: "learner",
    seats: null,
    startedAt: null,
    status: "active",
    stripeCustomerId: null,
    stripeScheduleId: null,
    stripeSubscriptionId: null,
    trialEnd,
    trialStart: null,
    userId: "learner",
  };
}

function nextChange({
  companyReturns = [],
  deadlineTimeZones = [],
  now = NOW,
  subscription = null,
  timeZone,
}: {
  companyReturns?: number[];
  deadlineTimeZones?: string[];
  now?: Date;
  subscription?: Subscription | null;
  timeZone: string;
}): string {
  return new Date(
    getNextChangeAt({
      companyReturns,
      deadlineTimeZones,
      localDate: getDateInTimeZone({ date: now, timeZone }),
      now,
      sessionExpiresAt: new Date(now.getTime() + 30 * 24 * MS_PER_HOUR),
      subscription,
      timeZone,
    }),
  ).toISOString();
}

describe(getNextChangeAt, () => {
  it("reads again when the allowance starts over at UTC midnight, before a later local one", () => {
    expect(nextChange({ timeZone: "America/Sao_Paulo" })).toBe("2026-03-11T00:00:00.000Z");
  });

  it("reads again at a local midnight that comes before UTC's", () => {
    expect(nextChange({ timeZone: "Asia/Tokyo" })).toBe("2026-03-10T15:00:00.000Z");
  });

  it("reads again when an App Store period ends before either midnight", () => {
    const periodEnd = new Date(NOW.getTime() + MS_PER_HOUR);

    expect(nextChange({ subscription: appleSubscription({ periodEnd }), timeZone: "UTC" })).toBe(
      periodEnd.toISOString(),
    );
  });

  it("reads again when a company pays for lessons again before either midnight", () => {
    const back = NOW.getTime() + MS_PER_HOUR;

    expect(nextChange({ companyReturns: [back], timeZone: "UTC" })).toBe(
      new Date(back).toISOString(),
    );
  });

  it("never waits for a moment already past", () => {
    const subscription = appleSubscription({
      periodEnd: new Date(NOW.getTime() + 40 * 24 * MS_PER_HOUR),
      trialEnd: new Date(NOW.getTime() - MS_PER_HOUR),
    });

    expect(nextChange({ subscription, timeZone: "America/Sao_Paulo" })).toBe(
      "2026-03-11T00:00:00.000Z",
    );
  });
});
