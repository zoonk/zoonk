import { prisma } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { type SavedItemFacts } from "../plans/_utils/selected-item-contract";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

vi.mock("../sessions/session-builder", { spy: true });

async function dueBossFixture(
  bossFor?: (skillIds: string[]) => NonNullable<SavedItemFacts["boss"]>,
) {
  const user = await userFixture();

  const { goal, plan, planItems, skills } = await sessionGoalFixture({
    itemsPerSkill: 10,
    userId: user.id,
  });

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  await prisma.planItem.updateMany({
    data: { completedAt: SESSION_NOW, status: "done" },
    where: { id: { in: planItems.map((item) => item.id) } },
  });

  const item = await checkpointItemFixture({ kind: "boss", planId: plan.id, position: 3 });

  if (bossFor) {
    const boss = bossFor(skills.map((skill) => skill.id));

    const facts: SavedItemFacts = {
      boss,
      minutes: boss.minutes,
      parts: { checkpoint: boss.minutes, practice: 0, unwritten: 0, written: 0 },
      schemaVersion: 1,
      skillIds: boss.testedSkillIds,
    };

    await prisma.planItem.update({ data: { facts }, where: { id: item.id } });
  }

  await layOutPlanFixture(plan.id);
  mockSession(user.id);

  return { boss: item, goal, plan, skills, user };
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

  it("previews only the later phase topics Start asks once reached", async () => {
    const user = await userFixture();

    const { goal, plan, planItems, skills } = await sessionGoalFixture({
      itemsPerSkill: 10,
      userId: user.id,
    });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    await prisma.planItem.update({
      data: { completedAt: SESSION_NOW, status: "done" },
      where: { id: planItems[0]!.id },
    });

    await prisma.planItem.updateMany({
      data: { phase: 1 },
      where: { id: { in: [planItems[1]!.id, planItems[2]!.id] } },
    });

    const boss = await checkpointItemFixture({
      kind: "boss",
      phase: 1,
      planId: plan.id,
      position: 3,
    });

    const { bosses } = await layOutPlanFixture(plan.id);

    await prisma.planItem.updateMany({
      data: { completedAt: SESSION_NOW, status: "done" },
      where: { id: { in: bosses.map((earlier) => earlier.id) } },
    });

    mockSession(user.id);

    const preview = await readIntro(boss.id);

    await prisma.planItem.updateMany({
      data: { completedAt: SESSION_NOW, status: "done" },
      where: { id: { in: [planItems[1]!.id, planItems[2]!.id] } },
    });

    const started = await startChallenge({ input: { timeZone: "UTC" }, planItemId: boss.id });

    if (started.status !== "ready") {
      throw new Error(`Expected Start to open the real checkpoint, got ${started.status}`);
    }

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: started.destination.blockId },
    });

    const names = new Map(skills.map((skill) => [skill.id, skill.name]));
    const asked = readBlockPayload(block).skillIds.map((id) => names.get(id));

    expect({ asked, previewed: preview.topics.map((topic) => topic.name) }).toStrictEqual({
      asked,
      previewed: asked,
    });
  });

  it("previews unskipped teaching before an unreached challenge without expanding a reached offer", async () => {
    const { boss, plan, skills } = await dueBossFixture(() => ({
      kind: "text",
      minutes: 0,
      questions: 0,
      testedKeys: [],
      testedSkillIds: [],
      waiting: true,
    }));

    await prisma.planItem.updateMany({
      data: { completedAt: null, status: "todo" },
      where: { kind: "lesson", planId: plan.id },
    });

    await prisma.planItem.updateMany({
      data: { status: "skipped" },
      where: { kind: "lesson", planId: plan.id, skillId: skills[1]!.id },
    });

    const challenge = await readIntro(boss.id);

    expect(challenge.topics.map((topic) => topic.name)).toStrictEqual([
      skills[0]!.name,
      skills[2]!.name,
    ]);
  });
});
