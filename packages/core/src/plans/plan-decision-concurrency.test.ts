import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { holdLearnerLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { seenQuote } from "./_test-utils/seen-quote";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { proposePathChange } from "./path/edit-path";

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

  const proposal = await proposePathChange({
    goalId: goal.id,
    operations: [{ bias: "harder", kind: "setDifficultyBias" }],
    reason: "Harder questions.",
    source: "memory",
  });

  if (!("changeId" in proposal)) {
    throw new Error(`Expected a waiting proposal, received ${proposal.status}`);
  }

  return { changeId: proposal.changeId, goal, plan, user };
}

async function readPlan({ changeId, goal, plan }: Awaited<ReturnType<typeof setup>>) {
  const [savedPlan, savedGoal, snapshots] = await allAndDrain([
    db.query.plans
      .findFirst({ where: { id: plan.id }, with: { items: { orderBy: { position: "asc" } } } })
      .then(foundRow),
    db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    db.query.planChangeSnapshots.findMany({ where: { changeId } }),
  ]);

  return { goal: savedGoal, plan: savedPlan, snapshots };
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
    const before = await readPlan(fixture);

    const held = holdLearnerLock({
      beforeCommit: (tx) =>
        tx
          .update(tables.planChanges)
          .set({ status: "declined" })
          .where(eq(tables.planChanges.id, fixture.changeId))
          .returning()
          .then(foundRow),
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

    await expect(applying).resolves.toStrictEqual({ status: "gone" });
    await expect(readPlan(fixture)).resolves.toStrictEqual(before);

    await expect(
      db.query.planChanges.findFirst({ where: { id: fixture.changeId } }).then(foundRow),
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
      db.query.plans.findFirst({ where: { id: applied.plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ lessonsAskedAt: NOW });

    const declined = await setup();

    await decidePathChange({
      changeId: declined.changeId,
      decision: { status: "declined" },
      goalId: declined.goal.id,
    });

    await expect(listOwed(declined.user.id)).resolves.toStrictEqual([]);
  });
});
