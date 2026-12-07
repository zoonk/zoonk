import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { type BuildPlanInput } from "../planner/build-plan";
import { parsePlanSettings } from "../planner/plan-state";
import { getPlanInputsKey } from "./plan-inputs-key";
import { loadPlannerInputs } from "./planner-inputs";

const now = new Date("2026-12-06T12:00:00Z");

async function inputs(goal: Awaited<ReturnType<typeof goalFixture>>) {
  return loadPlannerInputs({
    difficultyBias: "standard",
    goal,
    graph: { phases: [], skills: [] },
    languageFocus: "conversation",
    mockReplan: parsePlanSettings({}).mockReplan,
    now,
    skippedAreas: [],
    targetDate: null,
    userId: goal.userId,
  });
}

function key(unitCalls: BuildPlanInput["unitCalls"]) {
  return getPlanInputsKey({
    input: {
      goal: { dailyMinutes: 10, kind: "language", targetDate: null },
      graph: { phases: [], skills: [] },
      items: [],
      lessons: [],
      mockMinutes: 0,
      mode: "forced",
      paceFactor: 1,
      prerequisites: new Map(),
      readiness: new Map(),
      settings: parsePlanSettings({}),
      today: now,
      unitCalls,
    },
    items: [],
  });
}

describe("the learner's planned call share", () => {
  it("splits one share over active conversation goals and keys changes in that count", async () => {
    const user = await userFixture();

    const first = await goalFixture({
      details: { languageFocus: "conversation", level: "A1" },
      kind: "language",
      targetLanguage: "es",
      userId: user.id,
    });

    const single = await inputs(first);

    const second = await goalFixture({
      details: { languageFocus: "conversation", level: "A1" },
      kind: "language",
      targetLanguage: "fr",
      userId: user.id,
    });

    await Promise.all([
      goalFixture({
        details: { languageFocus: "balanced" },
        kind: "language",
        targetLanguage: "de",
        userId: user.id,
      }),
      goalFixture({
        details: { languageFocus: "conversation" },
        kind: "language",
        status: "paused",
        targetLanguage: "it",
        userId: user.id,
      }),
      goalFixture({
        details: { languageFocus: "conversation", reason: "certificate" },
        kind: "language",
        targetLanguage: "en",
        userId: user.id,
      }),
      goalFixture({ details: { languageFocus: "conversation" }, kind: "learn", userId: user.id }),
    ]);

    const [one, two] = await Promise.all([inputs(first), inputs(second)]);

    expect(single.unitCalls).toMatchObject({ activeGoals: 1, budgetMinutes: 52 });
    expect(one.unitCalls).toMatchObject({ activeGoals: 2, budgetMinutes: 26 });
    expect(two.unitCalls?.budgetMinutes).toBe(26);
    expect(key(one.unitCalls)).not.toBe(key(single.unitCalls));

    await prisma.goal.update({ data: { status: "paused" }, where: { id: second.id } });

    const resumed = await inputs(first);

    expect(resumed.unitCalls).toStrictEqual(single.unitCalls);
  });
});
