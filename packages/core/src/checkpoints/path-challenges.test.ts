import { prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick } from "../stops/_test-utils/path-goal";
import { playBlock, startedStop } from "../stops/_test-utils/play-stop";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

const INPUT = { timeZone: PATH_ZONE };

async function readChallenge(planItemId: string) {
  const result = await getChallenge({ input: INPUT, planItemId });

  if (result.status !== "ready") {
    throw new Error(`Expected the challenge, got ${result.status}`);
  }

  return result.challenge;
}

async function start(planItemId: string) {
  const result = await startChallenge({ input: INPUT, planItemId });

  if (result.status !== "ready") {
    throw new Error(`Expected the challenge to start, got ${result.status}`);
  }

  return result.destination;
}

async function fightFixture() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);

  const { goal, items } = await pathGoalFixture();
  return { fight: pick(items, items.length - 1), goal };
}

describe("a stage's fight opened by its plan item", () => {
  it("can start before the stage's lessons are over, as the block its stop goes on with", async () => {
    const { fight, goal } = await fightFixture();

    await expect(readChallenge(fight.id)).resolves.toMatchObject({
      blockId: null,
      passMark: 5,
      questions: 7,
      rematch: false,
      stage: 1,
      status: "ready",
    });

    const destination = await start(fight.id);

    await expect(readChallenge(fight.id)).resolves.toMatchObject({
      blockId: destination.blockId,
      status: "started",
    });

    await expect(start(fight.id)).resolves.toStrictEqual(destination);

    await expect(
      startedStop({ goalId: goal.id, stopKey: `boss:${fight.stage}` }),
    ).resolves.toMatchObject({ opening: { blockId: destination.blockId } });

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(1);
  });

  it("can be fought again the same day after a fight that wasn't won", async () => {
    const { fight } = await fightFixture();
    const lost = await start(fight.id);

    await playBlock({ ...lost, right: false });

    await expect(getCheckpoint(lost.blockId)).resolves.toMatchObject({
      checkpoint: { result: { passed: false }, retry: "open", status: "completed" },
      status: "ready",
    });

    await expect(readChallenge(fight.id)).resolves.toMatchObject({
      rematch: true,
      result: { passed: false },
      status: "ready",
    });

    const again = await start(fight.id);

    expect(again.blockId).not.toBe(lost.blockId);

    await expect(getCheckpoint(again.blockId)).resolves.toMatchObject({
      checkpoint: { rematch: true, result: null, status: "active" },
    });
  });
});
