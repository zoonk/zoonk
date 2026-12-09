import { prisma } from "@zoonk/db";
import { unplannedCheckpointFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { createGoalPath } from "../plans/create-goal-plan";
import { getGoalPath } from "../plans/get-goal-plan";
import { lookUpPlanData } from "./_utils/lookups/plan-lookups";
import { loadPlanDayContext } from "./_utils/plan-day-context";

async function selectedCheckpointFixture() {
  const user = await userFixture();
  const fixture = await unplannedCheckpointFixture({ userId: user.id });
  await createGoalPath({ goalId: fixture.goal.id, graph: fixture.graph });
  mockSession(user.id);

  await prisma.$transaction(async (tx) => {
    await markPlansChanged(tx, { planIds: [fixture.plan.id] });
    await tx.planItem.deleteMany({ where: { kind: "boss", planId: fixture.plan.id } });
  });

  const result = await getGoalPath(fixture.goal.id);

  if (result.status !== "ready") {
    throw new Error("Expected the actual selected Plan");
  }

  const checkpoint = result.plan.phases[0]?.checkpoint;

  expect(checkpoint).toBeNull();

  return { ...fixture, checkpoint, view: result.plan };
}

describe("Buddy reads selected items that the next POST has not saved yet", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2020-09-28T12:00:00Z"));
  });

  afterEach(() => vi.useRealTimers());

  it("never fabricates a challenge link", async () => {
    const fixture = await selectedCheckpointFixture();

    const read = await countDatabaseStatements(() =>
      lookUpPlanData({
        area: null,
        goal: fixture.goal,
        linkScope: { activeGoal: true },
        query: null,
        what: "challenges",
      }),
    );

    expect(read.writes).toBe(0);

    const challenges =
      read.result.status === "found" && read.result.what === "challenges"
        ? read.result.challenges
        : [];

    expect(challenges.every((challenge) => challenge.link === null)).toBe(true);
  });

  it("describes the open set without an unsaved challenge link", async () => {
    const fixture = await selectedCheckpointFixture();

    const read = await countDatabaseStatements(() =>
      loadPlanDayContext({ goal: fixture.goal, plan: fixture.view, scope: { activeGoal: true } }),
    );

    expect(read.writes).toBe(0);

    expect(read.result.challenges.every((challenge) => challenge.link === null)).toBe(true);

    expect(read.result.today?.items).toContainEqual(
      expect.objectContaining({ kind: "lesson", title: expect.any(String) }),
    );
  });
});
