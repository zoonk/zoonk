import { type Organization, type User, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { vi } from "vitest";
import { MICROS_PER_DOLLAR } from "../brands/billing/_utils/bill-amounts";

export const TEST_AI_PRICE = 2;
const DAYS_LEFT = 20;

export function setAiPrice(price: number | null = TEST_AI_PRICE): void {
  vi.stubEnv("BRAND_AI_PRICE", price === null ? "" : String(price));
}

export function actorOf(organization: Pick<Organization, "id" | "slug">, user: Pick<User, "id">) {
  return {
    clientId: "dashboard",
    organizationId: organization.id,
    role: "owner",
    seesTeam: true,
    slug: organization.slug,
    userId: user.id,
  } as const;
}

/** A company with a page, a running month and, when given, a limit in dollars. */
export async function payingCompany({ limit }: { limit?: number } = {}) {
  const site = await brandSiteFixture({
    site: limit ? { monthlyLimitMicros: BigInt(limit * MICROS_PER_DOLLAR) } : {},
  });

  const organizationId = site.organization.id;
  const now = Date.now();

  const subscription = await prisma.subscription.create({
    data: {
      periodEnd: new Date(now + DAYS_LEFT * MS_PER_DAY),
      periodStart: new Date(now - 10 * MS_PER_DAY),
      plan: "company",
      provider: "stripe",
      referenceId: organizationId,
      status: "active",
      stripeSubscriptionId: `sub_${organizationId}`,
    },
  });

  return { ...site, organizationId, subscription };
}

export async function companyLesson({
  organizationId,
  written = true,
}: {
  organizationId: string | null;
  written?: boolean;
}) {
  const { lesson } = await playableLessonFixture({
    lesson: { organizationId },
    steps: ["explanation", "summary"],
  });

  return written
    ? lesson
    : prisma.lesson.update({ data: { contentStatus: "pending" }, where: { id: lesson.id } });
}

/** An account that accepted the company's notice and started a plan there that holds the lessons. */
export async function companyLearner({
  consented = true,
  lessonIds,
  organizationId,
}: {
  consented?: boolean;
  lessonIds: readonly string[];
  organizationId: string;
}) {
  const user = await userFixture();
  const goal = await goalFixture({ organizationId, timezone: "UTC", userId: user.id });

  await Promise.all([
    planFixture({
      goalId: goal.id,
      items: lessonIds.map((lessonId, position) => ({ kind: "lesson", lessonId, position })),
    }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    prisma.brandPerson.create({
      data: {
        consentedAt: consented ? new Date() : null,
        currentGoalId: goal.id,
        organizationId,
        userId: user.id,
      },
    }),
  ]);

  return { goal, user };
}

export function listCharges(organizationId: string) {
  return prisma.brandCharge.findMany({ orderBy: { createdAt: "asc" }, where: { organizationId } });
}

export function getBillPeriod(organizationId: string) {
  return prisma.brandPeriod.findFirstOrThrow({
    orderBy: { startsAt: "desc" },
    where: { organizationId },
  });
}
