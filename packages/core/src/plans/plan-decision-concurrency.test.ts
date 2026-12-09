import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { getTodayStudySession } from "../sessions/_test-utils/open-today";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { seenQuote } from "./_test-utils/seen-quote";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./decide-plan-change";
import { proposePathChange } from "./propose-plan-change";

const NOW = new Date("2020-09-28T12:00:00Z");
/** A rejected sibling must finish before the body releases its clock and authenticated actor. */
async function allAndDrain<const T extends readonly unknown[]>(operations: T) {
  try {
    return await Promise.all(operations);
  } finally {
    await Promise.allSettled(operations);
  }
}

async function setup() {
  const [user, library] = await allAndDrain([
    userFixture(),
    planLibraryFixture({ skills: [{ lessons: 8 }, { lessons: 6 }] }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2020-09-28" },
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);
  const day = await getTodayStudySession({ goalId: goal.id, timeZone: "UTC" });

  expect(day.status).toBe("ready");

  const proposal = await proposePathChange({
    goalId: goal.id,
    operations: [{ areas: ["Math"], kind: "skipAreas" }],
    reason: "Shorter days.",
    source: "memory",
  });

  if (!("changeId" in proposal)) {
    throw new Error(`Expected a waiting proposal, received ${proposal.status}`);
  }

  return { changeId: proposal.changeId, goal, plan, user };
}

async function readPlanAndDay({ changeId, goal, plan }: Awaited<ReturnType<typeof setup>>) {
  const [savedPlan, savedGoal, day, snapshots] = await allAndDrain([
    prisma.plan.findUniqueOrThrow({
      include: { items: { orderBy: { position: "asc" } } },
      where: { id: plan.id },
    }),
    prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
    prisma.studySession.findFirstOrThrow({
      include: { blocks: { orderBy: { position: "asc" } } },
      where: { goalId: goal.id, localDate: new Date("2020-09-28T00:00:00Z") },
    }),
    prisma.planChangeSnapshot.findMany({ where: { changeId } }),
  ]);

  return { day, goal: savedGoal, plan: savedPlan, snapshots };
}

describe("plan decisions preserve the first committed answer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not apply a proposal declined while Apply was computing", async () => {
    const fixture = await setup();
    const before = await readPlanAndDay(fixture);

    expect(before.day.blocks.length).toBeGreaterThan(0);

    const held = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.planChange.update({ data: { status: "declined" }, where: { id: fixture.changeId } }),
      userId: fixture.user.id,
    });

    const pid = await held.pid;

    const applying = decidePathChange({
      changeId: fixture.changeId,
      decision: { quote: await seenQuote(fixture.changeId), status: "applied", timeZone: "UTC" },
      goalId: fixture.goal.id,
    });

    const settled = Promise.allSettled([held.done, applying]);

    try {
      await waitForBlockedStatement(pid, /SELECT id FROM users/u);
    } finally {
      held.release();
      await settled;
    }

    await held.done;

    await expect(applying).resolves.toStrictEqual({ status: "conflict" });
    await expect(readPlanAndDay(fixture)).resolves.toStrictEqual(before);

    await expect(
      prisma.planChange.findUniqueOrThrow({ where: { id: fixture.changeId } }),
    ).resolves.toMatchObject({ status: "declined" });
  });

  it("owes the lessons an applied proposal brings in, and nothing for a decline", async () => {
    const applied = await setup();

    await decidePathChange({
      changeId: applied.changeId,
      decision: { quote: await seenQuote(applied.changeId), status: "applied", timeZone: "UTC" },
      goalId: applied.goal.id,
    });

    await expect(listOwed(applied.user.id)).resolves.toStrictEqual([
      {
        input: { goalId: applied.goal.id, lessonsAskedAt: NOW.getTime() },
        key: applied.goal.id,
        kind: "prepareGoalLessons",
      },
    ]);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: applied.plan.id } }),
    ).resolves.toMatchObject({ lessonsAskedAt: NOW });

    const declined = await setup();

    await decidePathChange({
      changeId: declined.changeId,
      decision: { status: "declined" },
      goalId: declined.goal.id,
    });

    await expect(listOwed(declined.user.id)).resolves.toStrictEqual([]);
  });

  it("rolls back a decline whose proposal was declined while it waited for its marker", async () => {
    const fixture = await setup();
    const before = await readPlanAndDay(fixture);

    const original = await prisma.planChange.findUniqueOrThrow({ where: { id: fixture.changeId } });

    const held = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.planChange.update({ data: { status: "declined" }, where: { id: fixture.changeId } }),
      userId: fixture.user.id,
    });

    const pid = await held.pid;

    const declining = decidePathChange({
      changeId: fixture.changeId,
      decision: { status: "declined" },
      goalId: fixture.goal.id,
    });

    const settled = Promise.allSettled([held.done, declining]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      held.release();
      await settled;
    }

    await held.done;

    await expect(declining).resolves.toStrictEqual({ status: "conflict" });
    await expect(readPlanAndDay(fixture)).resolves.toStrictEqual(before);

    await expect(
      prisma.planChange.findUniqueOrThrow({ where: { id: fixture.changeId } }),
    ).resolves.toMatchObject({ payload: original.payload, status: "declined" });
  });
});
