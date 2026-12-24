import { found, prisma } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { type DifficultyBias } from "../plans/path/plan-state";
import { blockPracticeFixture } from "./_test-utils/block-questions";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { readBlockPayload } from "./block-payload";

const DIFFICULTIES = { easy: -1, hard: 1, medium: 0 } as const;

async function practiceDay(difficultyBias: DifficultyBias) {
  const user = await userFixture();

  const { goal, plan, planItems, skills } = await sessionGoalFixture({
    fightsDone: true,
    itemsPerSkill: 0,
    lessons: 1,
    userId: user.id,
  });

  const skillId = skills[0]?.id ?? "";

  const [easy, medium, hard] = await Promise.all(
    [DIFFICULTIES.easy, DIFFICULTIES.medium, DIFFICULTIES.hard].map((difficulty) =>
      itemFixture({ difficulty, skillId }),
    ),
  );

  assert(planItems[0]);

  await Promise.all([
    found(prisma.orm.public.PlanItem.where({ id: planItems[0].id }).updateAll({ status: "done" })),
    found(
      prisma.orm.public.Plan.where({ id: plan.id }).updateAll({ settings: { difficultyBias } }),
    ),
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

  afterEach(() => {
    vi.useRealTimers();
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
