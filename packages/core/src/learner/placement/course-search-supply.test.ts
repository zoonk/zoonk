import { db, eq, foundRow, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { LEARNER_LOCK, holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { recordPlacementPrepared } from "../../lookahead/placement-item-skills";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { lowGuessTapItems } from "../_test-utils/placement-tap-items";
import { readPlacementAttempt } from "./_utils/placement-attempt-record";
import { getGoalPlacement } from "./get-goal-placement";
import { startPlacementSitting } from "./start-placement-sitting";

describe("preparing course placement", () => {
  it("freezes the first eligible bank only in its writer and ignores later supplies", async () => {
    const user = await userFixture();

    const { goal, plan, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [8],
      userId: user.id,
    });

    mockSession(user.id);
    const goalId = goal.id;

    const read = async () =>
      readPlacementAttempt(foundRow(await db.query.goals.findFirst({ where: { id: goalId } })))
        .attempt?.search;

    await expect(startPlacementSitting({ goalId, input: {} })).resolves.toMatchObject({
      placement: { next: null, status: "waitingForQuestions" },
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { next: null, status: "waitingForQuestions" },
    });

    await expect(read()).resolves.toMatchObject({ topics: null });

    let details: unknown = null;

    const edit = holdLock({
      beforeCommit: (tx) =>
        tx
          .update(tables.goals)
          .set({ details: { ...(isJsonObject(details) ? details : {}), placementDeclined: false } })
          .where(eq(tables.goals.id, goalId)),
      lock: async (tx) => {
        await lockLearner(tx, { userId: user.id });
        ({ details } = foundRow(await tx.query.goals.findFirst({ where: { id: goalId } })));
      },
    });

    const pid = await edit.pid;
    const freeze = recordPlacementPrepared({ goalId, planRunId: plan.runId });

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      edit.release();
      await Promise.all([edit.done, freeze]);
    }

    const frozen = await read();

    expect(frozen?.topics?.length).toBe(8);

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { answered: 0, status: "asking" },
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));
    await recordPlacementPrepared({ goalId, planRunId: plan.runId });

    await expect(read()).resolves.toStrictEqual(frozen);
  });

  it("waits for a plan that's still being built, then asks from it", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: ["level"], level: "basic" },
      kind: "learn",
      userId: user.id,
    });

    await expect(startPlacementSitting({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      placement: { next: null, status: "waitingForQuestions" },
    });

    const skills = await Promise.all(Array.from({ length: 4 }, () => skillFixture()));
    const plan = await planFixture({ goalId: goal.id, graph: { skills: plannedSkills(skills) } });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));
    await recordPlacementPrepared({ goalId: goal.id, planRunId: plan.runId });

    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: { answered: 0, status: "asking" },
    });
  });

  it("ends a test opened before its plan when the plan is too short for one", async () => {
    const user = await signInLearner();

    const goal = await goalFixture({
      details: { answered: ["level"], level: "basic" },
      kind: "learn",
      userId: user.id,
    });

    await startPlacementSitting({ goalId: goal.id, input: {} });

    const skill = await skillFixture();
    const plan = await planFixture({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

    await lowGuessTapItems(skill.id);
    await recordPlacementPrepared({ goalId: goal.id, planRunId: plan.runId });

    await expect(getGoalPlacement({ goalId: goal.id })).resolves.toMatchObject({
      placement: { status: "unavailable" },
    });
  });

  it("retries an incomplete writer from the same explicit sitting", async () => {
    const user = await userFixture();

    const { goal, plan, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [4],
      userId: user.id,
    });

    mockSession(user.id);
    const goalId = goal.id;
    const open = () => startPlacementSitting({ goalId, input: {} });
    const first = await open();

    if (first.status !== "ready" || !first.placement.attempt) {
      throw new Error("Expected a preparing sitting");
    }

    await recordPlacementPrepared({ goalId, planRunId: plan.runId });

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { next: null, status: "failed" },
    });

    await expect(open()).resolves.toMatchObject({
      placement: { attempt: { id: first.placement.attempt.id }, status: "waitingForQuestions" },
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));
    await recordPlacementPrepared({ goalId, planRunId: plan.runId });

    await expect(getGoalPlacement({ goalId })).resolves.toMatchObject({
      placement: { attempt: { id: first.placement.attempt.id }, status: "asking" },
    });
  });
});
