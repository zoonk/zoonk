import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdLearnerLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { markPlanItemsTestedOut, markSkillsKnown } from "../learner/_utils/known-skills";
import { NEW_SKILL_MEMORY } from "../learner/fsrs-scheduler";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";

async function readPlan(planId: string) {
  const items = await db.query.planItems.findMany({
    columns: { kind: true, lessonId: true, skillId: true, status: true },
    orderBy: { position: "asc" },
    where: { planId },
  });

  return { items };
}

const NOW = new Date("2020-09-28T12:00:00Z");

async function setup(status: "active" | "paused" = "active") {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Next steps"],
    skills: [
      { area: "Math", lessons: 6 },
      { area: "Math", lessons: 6, round: 1 },
    ],
  });

  const [source, other] = await Promise.all([
    unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
    unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
  ]);

  await createGoalPath({ goalId: source.goal.id, graph: library.graph });
  await createGoalPath({ goalId: other.goal.id, graph: library.graph });
  await db.update(tables.goals).set({ status }).where(eq(tables.goals.id, other.goal.id));
  mockSession(user.id);

  const [sourceShown, otherShown] = await Promise.all([
    readPlan(source.plan.id),
    readPlan(other.plan.id),
  ]);

  const { items } = await loadGoalPlan(source.goal.id);
  const skillId = library.skills[0]?.id ?? "";

  await markSkillsKnown({ knownAt: NOW, skillIds: [skillId], timeZone: "UTC", userId: user.id });

  const memory = () =>
    db.query.learnerSkills.findFirst({ where: { skillId, userId: user.id } }).then(foundRow);

  const known = await memory();

  const skipped = await markPlanItemsTestedOut({
    goalId: source.goal.id,
    items,
    knownSkillIds: new Set([skillId]),
    testedOutAt: new Date(),
    timeZone: "UTC",
  });

  const otherAfter = await readPlan(other.plan.id);

  const otherChange = foundRow(
    await db.query.planChanges.findFirst({
      where: { kind: "testedOut", planId: other.plan.id, status: "applied" },
    }),
  );

  return {
    known,
    memory,
    otherAfter,
    otherGoalId: other.goal.id,
    otherShown,
    readOther: () => readPlan(other.plan.id),
    readSource: () => readPlan(source.plan.id),
    sourceShown,
    undoOther: () =>
      decidePathChange({
        changeId: otherChange.id,
        decision: { status: "undone" },
        goalId: other.goal.id,
      }),
    undoSource: () =>
      decidePathChange({
        changeId: skipped.changeId ?? "",
        decision: { status: "undone" },
        goalId: source.goal.id,
      }),
    user,
  };
}

describe("undoing a test-out shared across goals", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["active", "paused"] as const)(
    "gives the %s other goal its own undo and retains its assumed skills until then",
    async (status) => {
      const fixture = await setup(status);

      expect(fixture.otherAfter.items.some((item) => item.status === "testedOut")).toBe(true);

      await expect(fixture.undoSource()).resolves.toMatchObject({
        change: { status: "undone" },
        status: "updated",
      });

      await expect(fixture.readSource()).resolves.toStrictEqual(fixture.sourceShown);
      await expect(fixture.readOther()).resolves.toStrictEqual(fixture.otherAfter);
      await expect(fixture.memory()).resolves.toStrictEqual(fixture.known);

      await expect(fixture.undoOther()).resolves.toMatchObject({
        change: { status: "undone" },
        status: "updated",
      });

      await expect(fixture.readOther()).resolves.toStrictEqual(fixture.otherShown);
      await expect(fixture.memory()).resolves.toMatchObject(NEW_SKILL_MEMORY);
    },
  );

  it("clears the assumption when the only other goal keeping it was archived", async () => {
    const fixture = await setup();

    await db
      .update(tables.goals)
      .set({ status: "archived" })
      .where(eq(tables.goals.id, fixture.otherGoalId));

    await expect(fixture.undoSource()).resolves.toMatchObject({
      change: { status: "undone" },
      status: "updated",
    });

    // An archived goal is hidden, so its notice's undo can't be reached.
    await expect(fixture.memory()).resolves.toMatchObject(NEW_SKILL_MEMORY);
  });

  it("clears the last assumption when both goals undo concurrently", async () => {
    const fixture = await setup();
    const holder = holdLearnerLock({ userId: fixture.user.id });
    const pid = await holder.pid;
    const undos = Promise.all([fixture.undoSource(), fixture.undoOther()]);

    try {
      await waitForBlockedStatement(pid, /FROM users/u, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, undos]);
    }

    await expect(undos).resolves.toMatchObject([
      { change: { status: "undone" }, status: "updated" },
      { change: { status: "undone" }, status: "updated" },
    ]);

    await expect(fixture.readSource()).resolves.toStrictEqual(fixture.sourceShown);
    await expect(fixture.readOther()).resolves.toStrictEqual(fixture.otherShown);
    await expect(fixture.memory()).resolves.toMatchObject(NEW_SKILL_MEMORY);
  });
});
