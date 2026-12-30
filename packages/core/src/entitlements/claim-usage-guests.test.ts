import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useIsolatedBudgetDay } from "../_test-utils/isolated-budget-day";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { boundaries } from "../_test-utils/test-boundaries";
import { updatePathGoal } from "../goals/update-path-goal";
import { claimUsageForViewer } from "./_utils/claim-usage-for-viewer";
import { claimUsage } from "./claim-usage";
import {
  GUEST_DAILY_SPEND_BUDGET_MICROS,
  QUESTION_COST_MICROS,
  getEstimatedCostMicros,
} from "./limits";

function startLesson({ generated = false } = {}) {
  return claimUsage({ generated, kind: "lessonStart", targetId: randomUUID() });
}

function today() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

describe("guest usage", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await useIsolatedBudgetDay();
  });

  it("gives a guest five lessons, at most one of them newly generated", async () => {
    const guest = await signInLearner({ guest: true });

    await expect(startLesson({ generated: true })).resolves.toStrictEqual({ status: "allowed" });

    await expect(startLesson({ generated: true })).resolves.toStrictEqual({
      limit: { limit: 1, period: "total", resource: "generatedLessons", tier: "guest" },
      status: "limitReached",
    });

    await usageRecordsFixture({ count: 3, kind: "lessonStart", userId: guest.id });

    await expect(startLesson()).resolves.toStrictEqual({ status: "allowed" });

    await expect(startLesson()).resolves.toStrictEqual({
      limit: { limit: 5, period: "total", resource: "lessonStart", tier: "guest" },
      status: "limitReached",
    });
  });

  it("lets a guest start one goal, two uploads and no tutor or AI conversations", async () => {
    const guest = await signInLearner({ guest: true });

    await Promise.all([
      usageRecordsFixture({ count: 1, kind: "goal", userId: guest.id }),
      usageRecordsFixture({ count: 2, kind: "upload", userId: guest.id }),
    ]);

    const claims = await Promise.all(
      (["goal", "tutorMessage", "upload", "conversation"] as const).map((kind) =>
        claimUsage({ kind, targetId: randomUUID() }),
      ),
    );

    expect(claims.map((claim) => claim.status)).toStrictEqual([
      "limitReached",
      "limitReached",
      "limitReached",
      "limitReached",
    ]);
  });

  it("lets a guest who starts over during setup begin again twice, their written lesson included", async () => {
    const guest = await signInLearner({ guest: true });

    const setUp = async () => {
      const id = randomUUID();

      const claims = [
        await claimUsage({ kind: "goal", targetId: id }),
        await startLesson({ generated: true }),
      ];

      const goal = await goalFixture({ id, planRevealedAt: null, userId: guest.id });

      // The request can arrive twice.
      for (let request = 0; request < 2; request += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One after the other, as a retry is.
        await updatePathGoal({ goalId: goal.id, input: { status: "archived" } });
      }

      return claims.map((claim) => claim.status);
    };

    const begun = [await setUp(), await setUp(), await setUp(), await setUp()];

    expect(begun).toStrictEqual([
      ["allowed", "allowed"],
      ["allowed", "allowed"],
      ["allowed", "allowed"],
      ["limitReached", "limitReached"],
    ]);
  });

  it("keeps a guest's place taken by a goal whose plan they saw", async () => {
    const guest = await signInLearner({ guest: true });
    const id = randomUUID();

    await claimUsage({ kind: "goal", targetId: id });
    const goal = await goalFixture({ id, planRevealedAt: new Date(), userId: guest.id });
    await updatePathGoal({ goalId: goal.id, input: { status: "archived" } });

    await expect(claimUsage({ kind: "goal", targetId: randomUUID() })).resolves.toMatchObject({
      status: "limitReached",
    });
  });

  it("lets a guest start their goal after a day's small AI help, and use everything else they're allowed", async () => {
    const guest = await signInLearner({ guest: true });

    const used = (["assist", "explanation", "lessonStart", "mindMap"] as const).map((kind) => ({
      costMicros: getEstimatedCostMicros({ generated: true, kind }),
      count: { assist: 40, explanation: 5, lessonStart: 1, mindMap: 1 }[kind],
      createdAt: new Date(),
      generated: true,
      kind,
      userId: guest.id,
    }));

    await Promise.all(used.map((records) => usageRecordsFixture(records)));

    // A chapter's test-out and a fight, written for them.
    await usageRecordsFixture({
      costMicros: (32 + 7) * QUESTION_COST_MICROS,
      count: 1,
      createdAt: new Date(),
      kind: "upload",
      userId: guest.id,
    });

    await expect(claimUsage({ kind: "goal", targetId: randomUUID() })).resolves.toStrictEqual({
      status: "allowed",
    });
  });

  it("gives a guest one new mind map, while reading one that exists stays free", async () => {
    await signInLearner({ guest: true });
    const chapterId = randomUUID();

    await expect(
      claimUsage({ generated: true, kind: "mindMap", targetId: chapterId }),
    ).resolves.toStrictEqual({ status: "allowed" });

    await expect(
      claimUsage({ generated: true, kind: "mindMap", targetId: chapterId }),
    ).resolves.toStrictEqual({ status: "allowed" });

    await expect(
      claimUsage({ generated: true, kind: "mindMap", targetId: randomUUID() }),
    ).resolves.toStrictEqual({
      limit: { limit: 1, period: "total", resource: "mindMap", tier: "guest" },
      status: "limitReached",
    });
  });

  it.each([
    { day: 40, kind: "assist", month: 100 },
    { day: 5, kind: "explanation", month: 10 },
  ] as const)(
    "caps a guest's $kind at $day a day and $month a month",
    async ({ day, kind, month }) => {
      vi.setSystemTime(new Date(Date.UTC(2300 + Math.floor(Math.random() * 1000), 0, 15, 12)));
      const now = new Date();
      const guest = await signInLearner({ guest: true });

      await usageRecordsFixture({ count: day, createdAt: now, kind, userId: guest.id });

      await expect(claimUsage({ kind, targetId: randomUUID() })).resolves.toStrictEqual({
        limit: { limit: day, period: "day", resource: kind, tier: "guest" },
        status: "limitReached",
      });

      const other = await signInLearner({ guest: true });
      const earlier = new Date(now.getTime() - 10 * MS_PER_DAY);
      await usageRecordsFixture({ count: month, createdAt: earlier, kind, userId: other.id });

      await expect(claimUsage({ kind, targetId: randomUUID() })).resolves.toStrictEqual({
        limit: {
          availableAt: new Date(earlier.getTime() + 30 * MS_PER_DAY),
          limit: month,
          period: "rolling30Days",
          resource: kind,
          tier: "guest",
        },
        status: "limitReached",
      });
    },
  );

  it("asks a guest to create an account once the budget all guests share is spent, while an account goes on", async () => {
    await db
      .insert(tables.guestSpendDays)
      .values({ day: today(), spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS });

    const guest = await signInLearner({ guest: true });
    const signUpRequired = { status: "signUpRequired" };

    await expect(startLesson({ generated: true })).resolves.toStrictEqual(signUpRequired);

    await expect(claimUsage({ kind: "goal", targetId: randomUUID() })).resolves.toStrictEqual(
      signUpRequired,
    );

    await expect(claimUsage({ kind: "assist", targetId: randomUUID() })).resolves.toStrictEqual(
      signUpRequired,
    );

    await expect(startLesson({ generated: false })).resolves.toStrictEqual({ status: "allowed" });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, guest.id)),
    ).resolves.toBe(1);

    await signInLearner();

    await expect(claimUsage({ kind: "goal", targetId: randomUUID() })).resolves.toStrictEqual({
      status: "allowed",
    });

    await expect(claimUsage({ kind: "assist", targetId: randomUUID() })).resolves.toStrictEqual({
      status: "allowed",
    });
  });

  it("lets a guest continue once they create an account, with their usage moved to its caps", async () => {
    await db
      .insert(tables.guestSpendDays)
      .values({ day: today(), spentMicros: GUEST_DAILY_SPEND_BUDGET_MICROS });

    const guest = await signInLearner({ guest: true });

    await usageRecordsFixture({
      count: 20,
      createdAt: new Date(),
      kind: "assist",
      userId: guest.id,
    });

    await expect(claimUsage({ kind: "assist", targetId: randomUUID() })).resolves.toStrictEqual({
      status: "signUpRequired",
    });

    const account = await userFixture();

    await db
      .update(tables.usageRecords)
      .set({ userId: account.id })
      .where(eq(tables.usageRecords.userId, guest.id));

    mockSession(account.id);

    await expect(claimUsage({ kind: "assist", targetId: randomUUID() })).resolves.toStrictEqual({
      status: "allowed",
    });

    await usageRecordsFixture({
      count: 79,
      createdAt: new Date(),
      kind: "assist",
      userId: account.id,
    });

    await expect(claimUsage({ kind: "assist", targetId: randomUUID() })).resolves.toMatchObject({
      limit: { limit: 100, period: "day", resource: "assist", tier: "free" },
      status: "limitReached",
    });
  });

  it("takes each guest use's estimated cost from the budget all guests share, a goal weighing most", async () => {
    await signInLearner({ guest: true });

    await claimUsage({ generated: true, kind: "explanation", targetId: randomUUID() });
    await claimUsage({ kind: "goal", targetId: randomUUID() });
    await claimUsage({ kind: "assist", targetId: randomUUID() });

    await expect(
      db.query.guestSpendDays.findFirst({ where: { day: { eq: today() } } }),
    ).resolves.toMatchObject({ spentMicros: 1_825_000 });
  });

  it("never refuses a guest because the day's budget row was cleared while they claimed", async () => {
    const guests = await Promise.all(Array.from({ length: 20 }, () => userFixture()));
    const now = new Date();
    const claiming = new AbortController();

    const clear = (async () => {
      while (!claiming.signal.aborted) {
        // oxlint-disable-next-line no-await-in-loop -- Each clear waits for the one before.
        await db.delete(tables.guestSpendDays).where(eq(tables.guestSpendDays.day, today()));
      }
    })();

    const decisions = await Promise.all(
      guests.map((guest) =>
        claimUsageForViewer({
          generated: false,
          kind: "assist",
          now,
          targetId: randomUUID(),
          viewer: { isGuest: true, tier: "guest", userId: guest.id },
        }),
      ),
    );

    claiming.abort();
    await clear;

    expect(decisions.map((decision) => decision.status)).toStrictEqual(guests.map(() => "allowed"));
  });

  it("tells Sentry once when guests pass 80% of the day's budget", async () => {
    const alertLine = GUEST_DAILY_SPEND_BUDGET_MICROS * 0.8;

    await db.insert(tables.guestSpendDays).values({ day: today(), spentMicros: alertLine - 1 });

    await signInLearner({ guest: true });
    await claimUsage({ kind: "assist", targetId: randomUUID() });
    await claimUsage({ kind: "assist", targetId: randomUUID() });

    expect(boundaries["@sentry/nextjs"].captureMessage).toHaveBeenCalledExactlyOnceWith(
      "Guests passed the alert line of today's AI budget",
      expect.objectContaining({ level: "warning" }),
    );
  });
});
