import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import {
  WAITING_START,
  outlineSkill,
  waitingGoal,
} from "../library/curriculum/_test-utils/waiting-goals";
import {
  mockDecision,
  mockSearchTerms,
  uniqueWord,
} from "../library/identity/_test-utils/identity-mocks";
import * as planContext from "./_utils/plan-context";
import { createGoalPath } from "./create-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

async function changeGoalLevel({ goalId, userId }: { goalId: string; userId: string }) {
  await db.transaction(async (tx) => {
    await markLearnerChanged(tx, { planInputs: true, userId });

    await tx
      .update(tables.goals)
      .set({ details: { level: "advanced" } })
      .where(eq(tables.goals.id, goalId));
  });
}

function landAfterGoalRead(write: () => Promise<void>) {
  const load = planContext.loadPlanContext;

  return vi.spyOn(planContext, "loadPlanContext").mockImplementationOnce(async (input) => {
    await write();
    return load(input);
  });
}

describe("a plan worked out while the learner changes what it's planned from", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(WAITING_START);
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("plans a new goal again when the learner's level changes while it's worked out", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
    const goal = await goalFixture({ userId: user.id });

    await db
      .insert(tables.plans)
      .values({
        goalId: goal.id,
        settings: { startDate: WAITING_START.toISOString().slice(0, 10) },
      });

    landAfterGoalRead(() => changeGoalLevel({ goalId: goal.id, userId: user.id }));

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: [
          {
            area: "Physics",
            lessons: 8,
            name: skill.name,
            round: 0,
            skillId: skill.id,
            weight: null,
          },
        ],
      },
    });

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });
  });

  it("refreshes a plan again when the learner's level changes while it's worked out", async () => {
    const skill = await skillFixture();
    const { goal } = await waitingGoal(skill);
    await outlineSkill(skill);

    landAfterGoalRead(() => changeGoalLevel({ goalId: goal.id, userId: goal.userId }));

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "refreshed",
    });

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unchanged",
    });
  });
});
