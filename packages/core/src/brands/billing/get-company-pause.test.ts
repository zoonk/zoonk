import { prisma } from "@zoonk/db";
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

  return { subscription };
}

describe(getCompanyPause, () => {
  beforeEach(() => setAiPrice());

  afterEach(() => vi.unstubAllEnvs());

  it("says when the company pays again, and what the person's own plan has until then", async () => {
    const { subscription } = await visit({ limit: 49.35 });

    await expect(getCompanyPause()).resolves.toStrictEqual({
      backAt: subscription.periodEnd,
      lessonsLeft: FREE_LESSON_LIMIT,
    });
  });

  it("promises no return when the company's plan ends with the month", async () => {
    const { subscription } = await visit({ limit: 49.35 });

    await prisma.subscription.update({
      data: { cancelAtPeriodEnd: true },
      where: { id: subscription.id },
    });

    await expect(getCompanyPause()).resolves.toBeNull();
  });

  it("stays quiet while the company pays, and for someone it never paid for", async () => {
    await visit({});

    await expect(getCompanyPause()).resolves.toBeNull();

    await visit({ consented: false, limit: 49.35 });

    await expect(getCompanyPause()).resolves.toBeNull();
  });
});
