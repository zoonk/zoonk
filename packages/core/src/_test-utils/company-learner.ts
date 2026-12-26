import { type Organization, type User, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { vi } from "vitest";
import { MICROS_PER_DOLLAR } from "../brands/billing/_utils/bill-amounts";
import { listHeld, sumHeld } from "../brands/billing/_utils/held";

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

  const subscription = await subscriptionFixture({
    periodEnd: new Date(now + DAYS_LEFT * MS_PER_DAY),
    periodStart: new Date(now - 10 * MS_PER_DAY),
    plan: "company",
    referenceId: organizationId,
    stripeSubscriptionId: `sub_${organizationId}`,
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
    : db
        .update(tables.lessons)
        .set({ contentStatus: "pending" })
        .where(eq(tables.lessons.id, lesson.id))
        .returning()
        .then(foundRow);
}

/** The learner accepted the company's notice, so it pays for their work in this goal. */
export async function acceptCompany({
  consented = true,
  goalId,
  organizationId,
  userId,
}: {
  consented?: boolean;
  goalId: string;
  organizationId: string;
  userId: string;
}) {
  await db
    .insert(tables.brandPeople)
    .values({
      consentedAt: consented ? new Date() : null,
      currentGoalId: goalId,
      organizationId,
      userId,
    });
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
    acceptCompany({ consented, goalId: goal.id, organizationId, userId: user.id }),
  ]);

  return { goal, user };
}

export function listCharges(organizationId: string) {
  return db.query.brandCharges.findMany({
    orderBy: { createdAt: "asc" },
    where: { organizationId },
  });
}

/** The newest month, with what's set aside for all the company has going on. */
export async function getBillPeriod(organizationId: string) {
  const period = foundRow(
    await db.query.brandPeriods.findFirst({
      orderBy: { startsAt: "desc" },
      where: { organizationId },
    }),
  );

  return { ...period, reservedMicros: sumHeld(await listHeld(db, [organizationId])) };
}
