import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { chapterMapClaims } from "../mind-maps/_utils/bulk-chapters";
import { type UsageLedger, decideBundle } from "./_utils/usage-ledger";
import { claimUsage, claimUsageFor } from "./claim-usage";
import { getAllowance } from "./get-allowance";

const NOW = new Date("2026-11-13T12:00:00Z");
const WINDOW_MS = 30 * MS_PER_DAY;
const LIMIT = 20;

async function lessonAllowance() {
  const allowance = await getAllowance();
  return allowance?.items.find((entry) => entry.kind === "lessonStart");
}

function freeLedger({ now, starts }: { now: Date; starts: readonly Date[] }): UsageLedger {
  const inWindow = starts
    .filter((at) => at.getTime() > now.getTime() - WINDOW_MS)
    .toSorted((a, b) => b.getTime() - a.getTime());

  return {
    claimed: new Set(),
    now,
    prepared: new Map(),
    totals: {
      activeGoals: 0,
      callSpend: [],
      kinds: new Map(),
      lessonStarts: {
        count: inWindow.length,
        latest: inWindow.slice(0, LIMIT),
        latestPrepared: [],
        prepared: 0,
      },
      spentTodayMicros: 0,
    },
    viewer: { isGuest: false, tier: "free", userId: randomUUID() },
  };
}

describe("a map's bundle of lesson starts", () => {
  it("shows what a learner with no lesson starts gets for a chapter of 21 unwritten lessons", () => {
    const claims = chapterMapClaims({
      chapterId: randomUUID(),
      lessonIds: Array.from({ length: 21 }, () => randomUUID()),
    });

    const refused = decideBundle({ claims, ledger: freeLedger({ now: NOW, starts: [] }) });

    expect(refused.decision).toMatchObject({
      limit: { availableAt: null, resource: "chapterLessons" },
      status: "limitReached",
    });
  });
});

describe("admission against the database", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("refuses the 21st start when the 20th was stamped by a server whose clock is a second ahead", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await usageRecordsFixture({ count: 19, createdAt: NOW, userId: user.id });

    await usageRecordsFixture({
      count: 1,
      createdAt: new Date(NOW.getTime() + 1000),
      userId: user.id,
    });

    const decision = await claimUsage({ kind: "lessonStart", targetId: randomUUID() });

    expect(decision.status).toBe("limitReached");
  });

  it("shows what lessons written ahead and never started do to the next start", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await Promise.all(
      Array.from({ length: LIMIT }, () =>
        claimUsageFor({
          generated: true,
          kind: "lessonStart",
          targetId: randomUUID(),
          userId: user.id,
        }),
      ),
    );

    const runs = await db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id));
    const allowance = await getAllowance();
    const item = allowance?.items.find((entry) => entry.kind === "lessonStart");

    expect(runs).toBe(0);
    expect(item).toMatchObject({ availableAt: null, remaining: 20, usedLast30Days: 0 });

    const decision = await claimUsage({ kind: "lessonStart", targetId: randomUUID() });

    expect(decision.status).toBe("allowed");

    await expect(lessonAllowance()).resolves.toMatchObject({ remaining: 19, usedLast30Days: 1 });
  });

  it("counts a prepared lesson once from its first start, not its preparation date", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const targetId = randomUUID();
    vi.setSystemTime(new Date(NOW.getTime() - 40 * MS_PER_DAY));

    await expect(
      claimUsageFor({ generated: true, kind: "lessonStart", targetId, userId: user.id }),
    ).resolves.toMatchObject({ status: "allowed" });

    vi.setSystemTime(NOW);

    await expect(claimUsage({ kind: "lessonStart", targetId })).resolves.toMatchObject({
      status: "allowed",
    });

    await expect(
      db.query.usageRecords.findFirst({
        where: { kind: "lessonStart", targetId, userId: user.id },
      }),
    ).resolves.toMatchObject({
      countedAt: NOW,
      createdAt: new Date(NOW.getTime() - 40 * MS_PER_DAY),
      generated: true,
    });

    vi.setSystemTime(new Date(NOW.getTime() + MS_PER_DAY));
    await claimUsage({ kind: "lessonStart", targetId });

    await expect(lessonAllowance()).resolves.toMatchObject({ usedLast30Days: 1 });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(1);
  });

  it("serializes a start and automatic preparation of the same lesson into one counted row", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const targetId = randomUUID();
    const held = holdLearnerLock({ userId: user.id });
    const pid = await held.pid;

    const pending = [
      claimUsageFor({ generated: true, kind: "lessonStart", targetId, userId: user.id }),
      claimUsage({ kind: "lessonStart", targetId }),
      claimUsage({ kind: "lessonStart", targetId }),
    ];

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 3);
    } finally {
      held.release();
      await held.done;
    }

    await expect(Promise.all(pending)).resolves.toStrictEqual(
      Array.from({ length: 3 }, () => ({ status: "allowed" })),
    );

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(1);

    await expect(lessonAllowance()).resolves.toMatchObject({ remaining: 19, usedLast30Days: 1 });
  });

  it("bounds automatic preparation by counted plus unstarted lessons without charging those lessons to the learner", async () => {
    const user = await userFixture();
    mockSession(user.id);
    await usageRecordsFixture({ count: 14, createdAt: NOW, userId: user.id });

    const decisions = await Promise.all(
      Array.from({ length: 7 }, () =>
        claimUsageFor({
          generated: true,
          kind: "lessonStart",
          targetId: randomUUID(),
          userId: user.id,
        }),
      ),
    );

    expect(decisions.filter((decision) => decision.status === "allowed")).toHaveLength(6);

    expect(decisions.find((decision) => decision.status !== "allowed")).toStrictEqual({
      limit: {
        availableAt: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000),
        limit: 20,
        period: "rolling30Days",
        resource: "lessonPreparation",
        tier: "free",
      },
      status: "limitReached",
    });

    await expect(lessonAllowance()).resolves.toMatchObject({
      availableAt: null,
      remaining: 6,
      usedLast30Days: 14,
    });

    await expect(
      claimUsage({ kind: "lessonStart", targetId: randomUUID() }),
    ).resolves.toMatchObject({ status: "allowed" });
  });
});
