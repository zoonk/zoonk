import { found, prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { LIBRARY_BANK } from "../library/items/question-bank";
import { blockPracticeFixture } from "./_test-utils/block-questions";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { loadPracticeItems } from "./_utils/load-practice";
import { readBlockPayload } from "./block-payload";

describe("today's practice", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("never asks again what was answered in the last day, unless it closes a set whose other questions leave room", async () => {
    const user = await userFixture();

    const { goal, planItems, skills } = await sessionGoalFixture({
      fightsDone: true,
      itemsPerSkill: 0,
      lessons: 1,
      userId: user.id,
    });

    const skillId = skills[0]?.id ?? "";

    const [rightToday, rightLastNight, missedToday, answeredDaysAgo, fresh] = await Promise.all(
      Array.from({ length: 5 }, () => itemFixture({ skillId })),
    );

    assert(planItems[0]);

    await Promise.all([
      found(
        prisma.orm.public.PlanItem.where({ id: planItems[0].id }).updateAll({
          completedAt: daysAgo(4),
          status: "done",
        }),
      ),
      dueSkillFixture({ due: daysAgo(-10), skillId, userId: user.id }),
      attemptFixture({
        answeredAt: new Date(SESSION_NOW.getTime() - 2 * MS_PER_HOUR),
        itemId: rightToday?.id,
        skillId,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: new Date(SESSION_NOW.getTime() - 20 * MS_PER_HOUR),
        itemId: rightLastNight?.id,
        skillId,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: new Date(SESSION_NOW.getTime() - MS_PER_HOUR),
        isCorrect: false,
        itemId: missedToday?.id,
        skillId,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: daysAgo(3),
        itemId: answeredDaysAgo?.id,
        skillId,
        userId: user.id,
      }),
    ]);

    mockSession(user.id);

    const practice = await loadPracticeItems({
      bank: LIBRARY_BANK,
      difficultyBias: "standard",
      examBlueprintId: null,
      excludeItemIds: new Set(),
      field: null,
      maxMinutes: 45,
      now: SESSION_NOW,
      picks: [1],
      skillIds: [skillId],
      typed: false,
      userId: user.id,
    });

    const rested = [fresh?.id, answeredDaysAgo?.id];

    expect(practice.map((item) => item.itemId)).toStrictEqual(rested);

    // Misses come back first, then what was answered longest ago.
    const closing = await blockPracticeFixture(goal.id);

    expect(readBlockPayload(closing).itemIds).toStrictEqual([
      ...rested,
      missedToday?.id,
      rightLastNight?.id,
      rightToday?.id,
    ]);
  });
});
