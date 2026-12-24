import { found, prisma } from "@zoonk/db";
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

    await found(
      prisma.orm.public.PlanItem.where({ id: planItems[0]!.id }).updateAll({
        completedAt: SESSION_NOW,
        status: "done",
      }),
    );

    await prisma.orm.public.PlanItem.where((row) =>
      row.id.in([planItems[1]!.id, planItems[2]!.id]),
    ).updateAndCount({ stage: 2 });

    const boss = await checkpointItemFixture({
      kind: "boss",
      planId: plan.id,
      position: 3,
      stage: 2,
    });

    const { closers } = await layOutPlanFixture(plan.id);

    await prisma.orm.public.PlanItem.where((row) =>
      row.id.in(closers.map((earlier) => earlier.id)),
    ).updateAndCount({ completedAt: SESSION_NOW, status: "done" });

    mockSession(user.id);

    const preview = await readIntro(boss.id);

    await prisma.orm.public.PlanItem.where((row) =>
      row.id.in([planItems[1]!.id, planItems[2]!.id]),
    ).updateAndCount({ completedAt: SESSION_NOW, status: "done" });

    const started = await startChallenge({ input: { timeZone: "UTC" }, planItemId: boss.id });

    if (started.status !== "ready") {
      throw new Error(`Expected Start to open the real checkpoint, got ${started.status}`);
    }

    const block = await prisma.orm.public.StudySessionBlock.where({
      id: started.destination.blockId,
    }).firstOrThrow();

    const names = new Map(skills.map((skill) => [skill.id, skill.name]));
    const asked = readBlockPayload(block).skillIds.map((id) => names.get(id));

    expect({ asked, previewed: preview.topics.map((topic) => topic.name) }).toStrictEqual({
      asked,
      previewed: asked,
    });
  });

  it("leaves out the topic of a lesson the learner skipped", async () => {
    const { fight, planItems, skills } = await dueFightFixture();

    await found(
      prisma.orm.public.PlanItem.where({ id: planItems[1]!.id }).updateAll({ status: "skipped" }),
    );

    const challenge = await readIntro(fight.id);

    expect(challenge.topics.map((topic) => topic.name)).toStrictEqual([
      skills[0]!.name,
      skills[2]!.name,
    ]);
  });
});
