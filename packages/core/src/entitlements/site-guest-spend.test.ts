import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useIsolatedBudgetDay } from "../_test-utils/isolated-budget-day";
import { boundaries } from "../_test-utils/test-boundaries";
import { claimGuestSpend, readGuestSpentMicros } from "./_utils/guest-spend-budget";
import { getUsagePeriodStarts } from "./_utils/usage-periods";
import { claimBundleInWrite, openUsageLedgerInWrite } from "./bundle-claims";
import { GUEST_DAILY_SPEND_BUDGET_MICROS } from "./limits";
import { reserveLessonDrawings } from "./reserve-lesson-drawings";

const LESSON = 500_000;

/** One guest after another on a page, as `count` of them start a new lesson. */
async function lessonsOn(organizationId: string | null, count: number): Promise<boolean[]> {
  const answers: boolean[] = [];

  for (let guest = 0; guest < count; guest += 1) {
    answers.push(
      // oxlint-disable-next-line no-await-in-loop -- Pages compete for the shared day; a page's guests take turns.
      await db.transaction((transaction) =>
        claimGuestSpend({ costMicros: LESSON, now: new Date(), organizationId, transaction }),
      ),
    );
  }

  return answers;
}

const countAdmitted = (answers: boolean[]) => answers.filter(Boolean).length;

async function page({ claimed = false } = {}) {
  const { organization } = await brandSiteFixture({
    site: { claimedAt: claimed ? new Date() : null },
  });

  return organization.id;
}

async function subscribe(organizationId: string) {
  const now = Date.now();

  await subscriptionFixture({
    periodEnd: new Date(now + MS_PER_DAY),
    periodStart: new Date(now - MS_PER_DAY),
    plan: "company",
    referenceId: organizationId,
  });
}

/** Leaves the unpaid pages' day with this much to spend. */
async function leaveUnpaidPages(micros: number) {
  await db
    .insert(tables.brandGuestSharedDays)
    .values({ day: getUsagePeriodStarts(new Date()).day, spentMicros: 50_000_000 - micros });
}

describe("what guests spend on company pages", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await useIsolatedBudgetDay();
  });

  it("stops at one day for all pages nobody pays for, claimed or not, however many there are", async () => {
    const pages = await Promise.all([
      ...Array.from({ length: 11 }, () => page()),
      page({ claimed: true }),
    ]);

    const answers = await Promise.all(pages.map((id) => lessonsOn(id, 11)));
    const admitted = answers.map((onPage) => countAdmitted(onPage));

    expect(admitted.reduce((sum, count) => sum + count, 0)).toBe(100);
    expect(admitted.slice(0, -1).every((count) => count <= 10)).toBe(true);

    expect(boundaries["@sentry/nextjs"].captureMessage).toHaveBeenCalledExactlyOnceWith(
      "Guests on unpaid company pages passed the alert line of today's AI budget",
      expect.objectContaining({ level: "warning" }),
    );

    // Nothing refused stays on a page's own day.
    const days = await db.query.brandGuestSpendDays.findMany({
      where: { organizationId: { in: [...pages] } },
    });

    expect(days.reduce((sum, day) => sum + day.spentMicros, 0)).toBe(100 * LESSON);
  });

  it("never closes a paying company's page or zoonk.com, nor they it", async () => {
    const [unpaid, paying] = await Promise.all([page({ claimed: true }), page({ claimed: true })]);
    await Promise.all([subscribe(paying), leaveUnpaidPages(LESSON)]);

    await expect(lessonsOn(unpaid, 2).then(countAdmitted)).resolves.toBe(1);
    await expect(lessonsOn(paying, 2).then(countAdmitted)).resolves.toBe(2);
    await expect(lessonsOn(null, 2).then(countAdmitted)).resolves.toBe(2);

    await expect(
      Promise.all([unpaid, paying, null].map((id) => readGuestSpentMicros(new Date(), id))),
    ).resolves.toStrictEqual([
      GUEST_DAILY_SPEND_BUDGET_MICROS,
      GUEST_DAILY_SPEND_BUDGET_MICROS - 24_000_000,
      2 * LESSON,
    ]);
  });

  it("charges the pictures and maps of a company's lessons to its page, not to zoonk.com", async () => {
    const [organizationId, guest] = await Promise.all([page({ claimed: true }), userFixture()]);
    const lessonId = randomUUID();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));

    await Promise.all([
      goalFixture({ organizationId, userId: guest.id }),
      db
        .insert(tables.usageRecords)
        .values({
          countedAt: new Date(),
          generated: true,
          kind: "lessonStart",
          targetId: lessonId,
          userId: guest.id,
        }),
    ]);

    await expect(
      db.transaction((tx) =>
        reserveLessonDrawings({
          lessonId,
          preparing: false,
          targetId: randomUUID(),
          tx,
          viewer: { isGuest: true, tier: "guest", userId: guest.id },
        }),
      ),
    ).resolves.toBe(true);

    const viewer = { isGuest: true, tier: "guest" as const, userId: guest.id };
    const claims = [{ generated: true, kind: "lessonStart" as const, targetId: randomUUID() }];

    await db.transaction(async (transaction) => {
      const now = new Date();
      const ledger = await openUsageLedgerInWrite({ claims, now, transaction, viewer });
      return claimBundleInWrite({ claims, ledger, transaction });
    });

    await expect(readGuestSpentMicros(new Date())).resolves.toBe(0);

    await expect(
      db.$count(
        tables.brandGuestSpendDays,
        matching.brandGuestSpendDays({ organizationId, spentMicros: { gt: 0 } }),
      ),
    ).resolves.toBe(1);
  });
});
