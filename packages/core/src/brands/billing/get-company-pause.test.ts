import { db, eq, tables } from "@zoonk/db";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  companyLearner,
  companyLesson,
  payingCompany,
  setAiPrice,
} from "../../_test-utils/company-learner";
import { mockSiteSession } from "../../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../../entitlements/limits";
import { getCompanyPause } from "./get-company-pause";

vi.mock(import("../../users/get-session"), () => ({
  getLearnerSession: vi.fn(),
  getSession: vi.fn(),
}));

async function visit({ consented, limit }: { consented?: boolean; limit?: number }) {
  const { organizationId, subscription } = await payingCompany({ limit });
  const lesson = await companyLesson({ organizationId });
  const { user } = await companyLearner({ consented, lessonIds: [lesson.id], organizationId });
  mockSiteSession({ organizationId, userId: user.id });

  return { subscription, userId: user.id };
}

describe(getCompanyPause, () => {
  beforeEach(() => setAiPrice());

  afterEach(() => vi.unstubAllEnvs());

  it("says when the company pays again, and what the person's own plan has once little is left", async () => {
    const { subscription, userId } = await visit({ limit: 49.35 });
    const backAt = subscription.periodEnd;

    await expect(getCompanyPause()).resolves.toStrictEqual({ backAt, lessonsLeft: null });

    await usageRecordsFixture({ count: FREE_LESSON_LIMIT - 2, userId });

    await expect(getCompanyPause()).resolves.toStrictEqual({ backAt, lessonsLeft: 2 });
  });

  it("promises no return when the company's plan ends with the month", async () => {
    const { subscription } = await visit({ limit: 49.35 });

    await db
      .update(tables.subscriptions)
      .set({ cancelAtPeriodEnd: true })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(getCompanyPause()).resolves.toBeNull();
  });

  it("stays quiet while the company pays, and for someone it never paid for", async () => {
    await visit({});

    await expect(getCompanyPause()).resolves.toBeNull();

    await visit({ consented: false, limit: 49.35 });

    await expect(getCompanyPause()).resolves.toBeNull();
  });
});
