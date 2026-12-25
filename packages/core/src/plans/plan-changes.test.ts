import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics"],
    skills: [
      { area: "Math", lessons: 8 },
      { area: "Biology", lessons: 6 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, plan, user };
}

describe("plan changes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("removes a focus that moves no lesson", async () => {
    const { goal, plan } = await setup();
    const { settings } = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    await db
      .update(tables.plans)
      .set({ settings: { ...(settings as object), focusAreas: ["Math"] } })
      .where(eq(tables.plans.id, plan.id));

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: [], kind: "focusAreas" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const stored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(stored.settings).toMatchObject({ focusAreas: [] });
  });

  it("answers a focus that moves no lesson unchanged, and saves nothing", async () => {
    const { goal, plan } = await setup();
    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["Math"], kind: "focusAreas" }] },
      }),
    ).resolves.toStrictEqual({
      onboardingMissions: null,
      reason: "alreadyIn",
      status: "unchanged",
    });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ settings: before.settings, version: before.version });

    await expect(
      db.$count(tables.planChanges, eq(tables.planChanges.planId, plan.id)),
    ).resolves.toBe(0);
  });

  it("refuses changes that can't apply and changes to other learners' plans", async () => {
    const { goal } = await setup();

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["History"], kind: "focusAreas" }] },
      }),
    ).resolves.toStrictEqual({ error: "unknownArea", status: "invalid" });

    await signInLearner();

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ bias: "harder", kind: "setDifficultyBias" }] },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("only undoes the latest edit", async () => {
    const { goal } = await setup();

    const change = (areas: string[]) =>
      changeGoalPath({ goalId: goal.id, input: { operations: [{ areas, kind: "skipAreas" }] } });

    const first = await change(["Biology"]);

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ bias: "harder", kind: "setDifficultyBias" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(
      decidePathChange({
        changeId: first.status === "applied" ? (first.change?.id ?? "") : "",
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toStrictEqual({ status: "conflict" });
  });
});
