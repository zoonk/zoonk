import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

vi.mock("../sessions/session-builder", { spy: true });

async function dueFightFixture() {
  const user = await userFixture();

  const { goal, plan, planItems, skills } = await sessionGoalFixture({
    itemsPerSkill: 10,
    userId: user.id,
  });

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  const fight = await checkpointItemFixture({ kind: "boss", planId: plan.id, position: 3 });

  await layOutPlanFixture(plan.id);
  mockSession(user.id);

  return { fight, plan, planItems, skills };
}

async function readIntro(planItemId: string) {
  const read = await getChallenge({ input: { timeZone: "UTC" }, planItemId });

  if (read.status !== "ready") {
    throw new Error("Expected the actual owned challenge intro");
  }

  return read.challenge;
}

describe("a challenge intro is a read", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("previews only the topics of its own stage that Start asks", async () => {
    const user = await userFixture();

    const { goal, plan, planItems, skills } = await sessionGoalFixture({
      itemsPerSkill: 10,
      userId: user.id,
    });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    await db
      .update(tables.planItems)
      .set({ completedAt: SESSION_NOW, status: "done" })
      .where(eq(tables.planItems.id, planItems[0]!.id));

    await db
      .update(tables.planItems)
      .set({ stage: 2 })
      .where(matching.planItems({ id: { in: [planItems[1]!.id, planItems[2]!.id] } }));

    const boss = await checkpointItemFixture({
      kind: "boss",
      planId: plan.id,
      position: 3,
      stage: 2,
    });

    const { closers } = await layOutPlanFixture(plan.id);

    await db
      .update(tables.planItems)
      .set({ completedAt: SESSION_NOW, status: "done" })
      .where(matching.planItems({ id: { in: closers.map((earlier) => earlier.id) } }));

    mockSession(user.id);

    const preview = await readIntro(boss.id);

    await db
      .update(tables.planItems)
      .set({ completedAt: SESSION_NOW, status: "done" })
      .where(matching.planItems({ id: { in: [planItems[1]!.id, planItems[2]!.id] } }));

    const started = await startChallenge({ input: { timeZone: "UTC" }, planItemId: boss.id });

    if (started.status !== "ready") {
      throw new Error(`Expected Start to open the real checkpoint, got ${started.status}`);
    }

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: started.destination.blockId } }),
    );

    const names = new Map(skills.map((skill) => [skill.id, skill.name]));
    const asked = readBlockPayload(block).skillIds.map((id) => names.get(id));

    expect({ asked, previewed: preview.topics.map((topic) => topic.name) }).toStrictEqual({
      asked,
      previewed: asked,
    });
  });

  it("leaves out the topic of a lesson the learner skipped", async () => {
    const { fight, planItems, skills } = await dueFightFixture();

    await db
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(eq(tables.planItems.id, planItems[1]!.id));

    const challenge = await readIntro(fight.id);

    expect(challenge.topics.map((topic) => topic.name)).toStrictEqual([
      skills[0]!.name,
      skills[2]!.name,
    ]);
  });
});
