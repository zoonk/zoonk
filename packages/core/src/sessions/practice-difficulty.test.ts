import { db, eq, foundRow, tables } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { type DifficultyBias } from "../plans/path/plan-state";
import { blockPracticeFixture } from "./_test-utils/block-questions";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  practiceGoalFixture,
} from "./_test-utils/session-goal";
import { readBlockPayload } from "./block-payload";

const DIFFICULTIES = { easy: -1, hard: 1, medium: 0 } as const;

async function practiceDay(difficultyBias: DifficultyBias) {
  const { goal, plan, planItems, skillId, user } = await practiceGoalFixture();

  const [easy, medium, hard] = await Promise.all(
    [DIFFICULTIES.easy, DIFFICULTIES.medium, DIFFICULTIES.hard].map((difficulty) =>
      itemFixture({ difficulty, skillId }),
    ),
  );

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, foundRow(planItems[0]).id)),
    db
      .update(tables.plans)
      .set({ settings: { difficultyBias } })
      .where(eq(tables.plans.id, plan.id)),
    dueSkillFixture({ due: daysAgo(-10), skillId, userId: user.id }),
  ]);

  mockSession(user.id);

  return { goal, ids: { easy: easy?.id, hard: hard?.id, medium: medium?.id } };
}

async function getPracticeItemIds(goalId: string): Promise<string[]> {
  const block = await blockPracticeFixture(goalId);

  return readBlockPayload(block).itemIds;
}

describe("practice steered by Too easy and Too hard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  it("asks the easiest questions first after Too hard", async () => {
    const { goal, ids } = await practiceDay("easier");

    await expect(getPracticeItemIds(goal.id)).resolves.toStrictEqual([
      ids.easy,
      ids.medium,
      ids.hard,
    ]);
  });

  it("asks the hardest questions first after Too easy", async () => {
    const { goal, ids } = await practiceDay("harder");

    await expect(getPracticeItemIds(goal.id)).resolves.toStrictEqual([
      ids.hard,
      ids.medium,
      ids.easy,
    ]);
  });
});
