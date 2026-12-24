import { countRows, prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { pickInBlock } from "../_test-utils/shown-choice";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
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

async function answerFirst({ blockId, sessionId }: { blockId: string; sessionId: string }) {
  const block = await prisma.orm.public.StudySessionBlock.where({ id: blockId }).firstOrThrow();
  const [itemId = ""] = getBlockItemIds(readBlockPayload(block));
  const item = await prisma.orm.public.Item.where({ id: itemId }).firstOrThrow();

  await answerStudyQuestion({
    blockId,
    input: {
      answer: pickInBlock({ blockId, item }),
      durationMs: 3000,
      itemId,
      timeZone: PATH_ZONE,
    },
    sessionId,
  });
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
    const stopKey = `boss:${fight.stage}`;

    await expect(readChallenge(fight.id)).resolves.toMatchObject({
      blockId: destination.blockId,
      status: "ready",
    });

    await expect(start(fight.id)).resolves.toStrictEqual(destination);

    await expect(startedStop({ goalId: goal.id, stopKey })).resolves.toMatchObject({
      opening: { blockId: destination.blockId, kind: "challenge", planItemId: fight.id },
    });

    await answerFirst(destination);

    await expect(readChallenge(fight.id)).resolves.toMatchObject({ status: "started" });

    await expect(startedStop({ goalId: goal.id, stopKey })).resolves.toMatchObject({
      opening: { blockId: destination.blockId, kind: "checkpoint" },
    });

    await expect(
      countRows(
        prisma.orm.public.StudySessionBlock.where((row) =>
          row.session.some((entry) => entry.goalId.eq(goal.id)),
        ),
      ),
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
