import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { playBlock, startedStop } from "../sets/_test-utils/play-stop";
import {
  SET_NOW,
  SET_ZONE,
  findOpenSet,
  finishedSets,
  pick,
  setGoalFixture,
} from "../sets/_test-utils/set-goal";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

const INPUT = { timeZone: SET_ZONE };

/** A goal on a path with two phases of lessons, each ending with its challenge. */
async function pathGoalFixture({ studied }: { studied: number }) {
  freezeClock();
  vi.setSystemTime(SET_NOW);

  const fixture = await setGoalFixture({
    chapters: [
      { lessons: 6, phase: 0, title: "Basics" },
      { lessons: 6, phase: 1, title: "Going further" },
    ],
  });

  const done = fixture.lessons.slice(0, studied).map((lesson) => lesson.id);

  await prisma.planItem.updateMany({
    data: { completedAt: SET_NOW, status: "done" },
    where: { lessonId: { in: done }, planId: fixture.plan.id },
  });

  await finishedSets({ count: Math.floor(studied / 3), goalId: fixture.goal.id });

  const bosses = fixture.items.filter((item) => item.kind === "boss");

  return { ...fixture, first: pick(bosses, 0), last: pick(bosses, 1) };
}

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

describe("a phase's challenge on a path", () => {
  it("has no day: it waits for its phase's lessons, then starts whichever set the learner is in", async () => {
    const { first, goal, items, lessons, plan } = await pathGoalFixture({ studied: 3 });

    await expect(readChallenge(first.id)).resolves.toMatchObject({
      blockId: null,
      canMove: false,
      date: null,
      rematch: false,
      status: "upcoming",
      waitReason: null,
    });

    await expect(startChallenge({ input: INPUT, planItemId: first.id })).resolves.toStrictEqual({
      status: "notToday",
    });

    await prisma.planItem.updateMany({
      data: { completedAt: SET_NOW, status: "done" },
      where: { lessonId: { in: lessons.slice(3, 6).map((lesson) => lesson.id) }, planId: plan.id },
    });

    await finishedSets({ count: 1, goalId: goal.id });

    await expect(readChallenge(first.id)).resolves.toMatchObject({ status: "ready" });

    const destination = await start(first.id);

    expect(destination).toMatchObject({ kind: "checkpoint" });

    await expect(readChallenge(first.id)).resolves.toMatchObject({
      blockId: destination.blockId,
      status: "started",
    });

    await expect(findOpenSet(goal.id)).resolves.toBeNull();

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: destination.blockId } }),
    ).resolves.toMatchObject({ kind: "checkpoint", status: "active" });

    expect(items).toContainEqual(expect.objectContaining({ id: first.id, status: "todo" }));
  });

  it("can be fought again the same day after a fight that wasn't won", async () => {
    const { first } = await pathGoalFixture({ studied: 6 });
    const lost = await start(first.id);

    await playBlock({ ...lost, right: false });

    await expect(getCheckpoint(lost.blockId)).resolves.toMatchObject({
      checkpoint: { result: { passed: false }, retry: "open", status: "completed" },
      status: "ready",
    });

    await expect(readChallenge(first.id)).resolves.toMatchObject({
      rematch: true,
      result: { passed: false },
      status: "ready",
    });

    const again = await start(first.id);

    expect(again.blockId).not.toBe(lost.blockId);

    await expect(readChallenge(first.id)).resolves.toMatchObject({
      blockId: again.blockId,
      status: "started",
    });

    await expect(getCheckpoint(again.blockId)).resolves.toMatchObject({
      checkpoint: { rematch: true, result: null, status: "active" },
    });
  });

  it("starts through its stop while the open set holds it", async () => {
    const { goal, last, lessons } = await pathGoalFixture({ studied: 9 });

    await startedStop({ goalId: goal.id, setId: null, stopKey: `lesson:${pick(lessons, 9).id}` });

    await expect(readChallenge(last.id)).resolves.toMatchObject({ status: "ready" });

    const destination = await start(last.id);
    const open = await findOpenSet(goal.id);

    expect(open?.stops.find((stop) => stop.planItemId === last.id)).toMatchObject({
      blockId: destination.blockId,
      kind: "phaseEvent",
      status: "todo",
    });

    await expect(start(last.id)).resolves.toStrictEqual(destination);
  });

  it("is not found for a mock the dated plan left behind", async () => {
    const { plan } = await pathGoalFixture({ studied: 0 });
    const mock = await planItemFixture({ kind: "mock", planId: plan.id, position: 99 });

    await expect(getChallenge({ input: INPUT, planItemId: mock.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(startChallenge({ input: INPUT, planItemId: mock.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
