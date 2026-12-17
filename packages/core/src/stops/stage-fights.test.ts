import { prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { readBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import {
  PATH_NOW,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playBlock, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { requestFightQuestionsFor } from "./fight-questions";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

async function reachedFight() {
  const fixture = await pathGoalFixture({
    chapters: [
      { lessons: 9, title: "How shares work" },
      { lessons: 9, title: "Living on dividends" },
    ],
  });

  const fight = pick(
    fixture.items.filter(({ kind }) => kind === "boss"),
    0,
  );

  await settleItems({
    ids: fixture.items.filter((item) => item.position < fight.position).map(({ id }) => id),
  });

  return { ...fixture, fight, stopKey: `boss:${fight.stage}` };
}

async function play({
  goalId,
  right,
  stopKey,
}: {
  goalId: string;
  right: boolean;
  stopKey: string;
}) {
  const { opening, stop } = await startedStop({ goalId, stopKey });

  if (opening.kind !== "checkpoint") {
    throw new Error(`Expected a fight, got ${opening.kind}`);
  }

  const { completion } = await playBlock({
    blockId: opening.blockId,
    right,
    sessionId: opening.sessionId,
  });

  const block = await prisma.studySessionBlock.findUniqueOrThrow({
    where: { id: opening.blockId },
  });

  return { block, completion, payload: readBlockPayload(block), stop };
}

function readStatus(id: string) {
  return prisma.planItem.findUniqueOrThrow({ select: { status: true }, where: { id } });
}

describe("a stage's fight", () => {
  it("asks seven questions on what the stage taught and completes it when it's won", async () => {
    setClock();
    const { fight, goal, skills, stopKey } = await reachedFight();
    const { completion, payload, stop } = await play({ goalId: goal.id, right: true, stopKey });
    const taught = new Set(skills.slice(0, 9).map(({ id }) => id));

    expect(stop).toMatchObject({ closes: "stage", kind: "trickster", questions: 7 });
    expect(payload.checkpoint).toMatchObject({ kind: "boss", passMark: 5, rematch: false });
    expect(payload.itemIds).toHaveLength(7);
    expect(payload.skillIds.every((id) => taught.has(id))).toBe(true);

    const [won] = completion.story?.beats ?? [];

    expect(won).toMatchObject({
      completes: {
        lessonsDone: 9,
        next: { lessons: 9, number: 2, title: "Living on dividends" },
        number: 1,
      },
      kind: "duelOutcome",
      outcome: "won",
    });

    expect(won).toHaveProperty("brainPower", expect.any(Number));

    expect(won && "brainPower" in won ? won.brainPower : 0).toBeGreaterThanOrEqual(
      BRAIN_POWER_BONUS.stageFight,
    );

    expect(completion.story?.beats.map(({ kind }) => kind)).not.toContain("block");
    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ stage: { number: 2 } });
  });

  it("goes on after a loss, stays open to win and pays its win once", async () => {
    setClock();
    const { fight, goal, stopKey } = await reachedFight();
    const lost = await play({ goalId: goal.id, right: false, stopKey });

    expect(lost.completion.story?.beats[0]).toMatchObject({
      completes: null,
      kind: "duelOutcome",
      outcome: "lost",
    });

    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "skipped" });
    await expect(readNext(goal.id)).resolves.toMatchObject({ stage: { number: 2 } });

    const won = await play({ goalId: goal.id, right: true, stopKey });

    expect(won.payload.checkpoint).toMatchObject({ rematch: true });
    expect(won.completion.story?.beats[0]).toMatchObject({ completes: null, outcome: "won" });
    expect(won.block.brainPower).toBeGreaterThanOrEqual(BRAIN_POWER_BONUS.stageFight);
    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });

    await expect(
      startStop({ goalId: goal.id, stopKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });
  });

  it("can be put off and won early, before the stage's lessons are over", async () => {
    setClock();
    const { goal, items } = await pathGoalFixture();
    const fight = pick(items, items.length - 1);
    const stopKey = `boss:${fight.stage}`;

    await expect(skippedStop({ goalId: goal.id, stopKey })).resolves.toMatchObject({
      next: { stage: { end: { state: "skipped" }, number: 1 }, status: "study" },
    });

    const early = await play({ goalId: goal.id, right: true, stopKey });

    expect(early.completion.story?.beats[0]).toMatchObject({ completes: null, outcome: "won" });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      stage: { end: { state: "done" }, lessonsDone: 0 },
    });
  });

  it("stays won when the subject its stage ended with leaves the plan", async () => {
    setClock();

    const { goal, items } = await pathGoalFixture({
      chapters: ["History", "Law", "Ethics"].map((title) => ({ area: title, lessons: 3, title })),
      goal: { kind: "exam" },
    });

    const fight = pick(items, items.length - 1);

    await play({ goalId: goal.id, right: true, stopKey: `boss:${fight.stage}` });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["Ethics"], kind: "skipAreas" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(readStatus(fight.id)).resolves.toStrictEqual({ status: "done" });
  });

  it("opens an attempt under way by its block, whichever device started it", async () => {
    setClock();
    const { goal, stopKey } = await reachedFight();
    const start = () => startedStop({ goalId: goal.id, stopKey });
    const [first, second] = await Promise.all([start(), start()]);

    expect(first.opening).toStrictEqual(second.opening);
    await expect(start()).resolves.toMatchObject({ opening: first.opening });
  });
});

describe(requestFightQuestionsFor, () => {
  it("asks once for the questions the coming fight is short of, before the learner reaches it", async () => {
    setClock();
    const { fight, goal, skills } = await reachedFight();
    const ask = () => requestFightQuestionsFor({ goalId: goal.id, userId: goal.userId });

    await expect(ask()).resolves.toStrictEqual({ status: "ready" });

    await prisma.item.deleteMany({ where: { skillId: { in: skills.map(({ id }) => id) } } });

    const first = await ask();

    expect(first).toMatchObject({
      challenges: [{ later: false, planItemId: fight.id }],
      status: "start",
    });

    await expect(ask()).resolves.toStrictEqual(first);

    await expect(
      prisma.usageRecord.count({ where: { targetId: fight.id, userId: goal.userId } }),
    ).resolves.toBe(1);
  });
});

describe("a fight saved before stages", () => {
  it("keeps its row and its attempt as the end of the stage its lessons landed in", async () => {
    setClock();
    const { goal, plan } = await pathGoalFixture({ saved: false });

    const rows = await listItems(plan.id);

    const old = await prisma.planItem.create({
      data: {
        kind: "boss",
        planId: plan.id,
        position: rows.length,
        status: "todo",
        titleSnapshot: "Basics",
      },
    });

    const { opening } = await startedStop({ goalId: goal.id, stopKey: "boss:1" });
    const saved = await listItems(plan.id);

    expect(saved.at(-1)).toMatchObject({ id: old.id, kind: "boss", stage: 1 });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({
        where: { id: opening.kind === "checkpoint" ? opening.blockId : "" },
      }),
    ).resolves.toMatchObject({ payload: { planItemId: old.id } });
  });
});
