import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { markPlanItemsTestedOut } from "../learner/_utils/known-skills";
import { testOutKnownPlanItems } from "../learner/_utils/test-out-known-plan-items";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { toBlockPayload } from "../sessions/block-payload";
import { markPlanInputsUntil } from "./_test-utils/mark-plan-inputs";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";

const NOW = new Date("2020-09-28T12:00:00Z");

describe("shared test-out notices", () => {
  it("recovers a committed skip on retry while preserving the entire shown day", async () => {
    freezeClock();
    vi.setSystemTime(NOW);
    const user = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 2 }] });

    const [source, other] = await Promise.all([
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
    ]);

    await createGoalPath({ goalId: source.goal.id, graph: library.graph });
    await createGoalPath({ goalId: other.goal.id, graph: library.graph });

    const day = await studySessionFixture({ goalId: other.goal.id, userId: user.id });

    const lessonId = library.lessons[0]?.id ?? "";

    const [pending, active, replay, reinforcement] = await Promise.all([
      studySessionBlockFixture({ lessonId, position: 0, sessionId: day.id }),
      studySessionBlockFixture({
        lessonId,
        position: 1,
        sessionId: day.id,
        startedAt: NOW,
        status: "active",
      }),
      studySessionBlockFixture({
        lessonId,
        payload: toBlockPayload({ extra: true }),
        position: 2,
        sessionId: day.id,
      }),
      studySessionBlockFixture({
        lessonId,
        payload: toBlockPayload({ reinforcement: true }),
        position: 3,
        sessionId: day.id,
      }),
    ]);

    const { items } = await loadGoalPlan(source.goal.id);

    const input = {
      followToday: false,
      goalId: source.goal.id,
      items,
      knownSkillIds: new Set([library.skills[0]?.id ?? ""]),
      testedOutAt: NOW,
      timeZone: "UTC",
    };

    await writeLearnerChange({ planInputs: true, userId: user.id }, (tx) =>
      testOutKnownPlanItems(tx, input),
    );

    const retry = () => markPlanItemsTestedOut({ ...input, items: [] });

    await expect(retry()).resolves.toMatchObject({ changeId: null, planItemIds: [] });

    const notices = () =>
      db.query.planChanges.findMany({ where: { kind: "testedOut", planId: other.plan.id } });

    const announced = await notices();

    expect(announced).toHaveLength(1);

    const skipped = await db.query.planItems.findMany({
      where: { planId: other.plan.id, status: "testedOut" },
    });

    expect(announced[0]?.payload).toMatchObject({
      planItemIds: expect.arrayContaining(skipped.map((item) => item.id)),
    });

    await retry();

    await expect(notices()).resolves.toStrictEqual(announced);

    const shown = [pending, active, replay, reinforcement];

    const blocks = () =>
      db.query.studySessionBlocks.findMany({
        orderBy: { position: "asc" },
        where: { sessionId: day.id },
      });

    await expect(blocks()).resolves.toStrictEqual(shown);

    mockSession(user.id);

    await expect(
      decidePathChange({
        changeId: announced[0]?.id ?? "",
        decision: { status: "undone" },
        goalId: other.goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(blocks()).resolves.toStrictEqual(shown);

    await expect(
      db.$count(
        tables.planItems,
        matching.planItems({ planId: other.plan.id, status: "testedOut" }),
      ),
    ).resolves.toBe(0);
  });

  it("still announces the test-out goal's own skip while another goal's plan is busy", async () => {
    freezeClock();
    vi.setSystemTime(NOW);
    const user = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 2 }] });

    const [source, other] = await Promise.all([
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
    ]);

    await createGoalPath({ goalId: source.goal.id, graph: library.graph });
    await createGoalPath({ goalId: other.goal.id, graph: library.graph });
    const { items } = await loadGoalPlan(source.goal.id);
    const stop = new AbortController();
    const marking = markPlanInputsUntil({ planId: other.plan.id, signal: stop.signal });

    const testOut = markPlanItemsTestedOut({
      goalId: source.goal.id,
      items,
      knownSkillIds: new Set([library.skills[0]?.id ?? ""]),
      testedOutAt: NOW,
      timeZone: "UTC",
    });

    try {
      await expect(testOut).resolves.toMatchObject({ changeId: expect.any(String) });
    } finally {
      stop.abort();

      await expect(marking).resolves.toBeGreaterThan(1);
    }

    await expect(
      db.$count(
        tables.planChanges,
        matching.planChanges({ kind: "testedOut", planId: source.plan.id }),
      ),
    ).resolves.toBe(1);
  });

  it("does not announce a shared test-out after its goal was archived", async () => {
    freezeClock();
    vi.setSystemTime(NOW);
    const user = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 2 }] });

    const [source, other] = await Promise.all([
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
      unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId: user.id }),
    ]);

    await createGoalPath({ goalId: source.goal.id, graph: library.graph });
    await createGoalPath({ goalId: other.goal.id, graph: library.graph });
    const { items } = await loadGoalPlan(source.goal.id);

    const input = {
      followToday: false,
      goalId: source.goal.id,
      items,
      knownSkillIds: new Set([library.skills[0]?.id ?? ""]),
      testedOutAt: NOW,
      timeZone: "UTC",
    };

    await writeLearnerChange({ planInputs: true, userId: user.id }, (tx) =>
      testOutKnownPlanItems(tx, input),
    );

    await db
      .update(tables.goals)
      .set({ status: "archived" })
      .where(eq(tables.goals.id, other.goal.id));

    const before = foundRow(await db.query.plans.findFirst({ where: { id: other.plan.id } }));
    await markPlanItemsTestedOut({ ...input, items: [] });

    await expect(
      db.$count(
        tables.planChanges,
        matching.planChanges({ kind: "testedOut", planId: other.plan.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.query.plans.findFirst({ where: { id: other.plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(before);
  });
});
