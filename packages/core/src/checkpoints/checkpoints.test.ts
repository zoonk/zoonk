import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { layOutPlanFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickItemInBlock } from "../_test-utils/shown-choice";
import { loadMilestoneCounts } from "../milestones/award-milestones";
import { answerBlockInOrder } from "../sessions/_test-utils/answer-block";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlock } from "../sessions/get-study-block";
import { startStudyBlock } from "../sessions/start-study-block";
import { findLastCheckpointResult } from "./_utils/checkpoint-results";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

async function bossSetup({ itemsPerSkill }: { itemsPerSkill?: number } = {}) {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ itemsPerSkill, lessons: 3, userId: user.id });
  const [first, second, third] = fixture.planItems;

  await db
    .update(tables.planItems)
    .set({ position: 5, stage: 2 })
    .where(eq(tables.planItems.id, foundRow(third).id));

  await db
    .update(tables.planItems)
    .set({ status: "done" })
    .where(matching.planItems({ id: { in: [first?.id ?? "", second?.id ?? ""] } }));

  const boss = await checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 2 });
  await layOutPlanFixture(fixture.plan.id);
  mockSession(user.id);

  return { ...fixture, boss, user };
}

async function startBoss(planItemId: string) {
  const started = await startChallenge({ input: { afterWriting: true }, planItemId });

  if (started.status !== "ready") {
    throw new Error(started.status);
  }

  return started.destination;
}

async function playCheckpoint({
  count,
  planItemId,
  right,
}: {
  count?: number;
  planItemId: string;
  right: boolean;
}) {
  const ref = await startBoss(planItemId);
  const detail = await getStudyBlock(ref);

  if (detail.status !== "ready") {
    throw new Error(detail.status);
  }

  const feedback = await answerBlockInOrder({ ...ref, count, right });
  const result = await finishStudyBlock({ ...ref, input: {} });

  return {
    block: { ...detail.detail.block, id: ref.blockId, questions: detail.detail.questions.length },
    detail,
    feedback,
    result,
    session: { id: ref.sessionId },
  };
}

describe("a stage's fight", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is a duel without hints that, when won, completes its stage and earns the Star glasses", async () => {
    const { boss, user } = await bossSetup();

    const { block, detail, feedback, result } = await playCheckpoint({
      planItemId: boss.id,
      right: true,
    });

    expect(block.checkpoint).toMatchObject({ kind: "boss", mock: false, passMark: 5 });
    expect(detail.status === "ready" && detail.detail.hints).toBe(false);

    expect(feedback[0]).toMatchObject({
      feedback: { correctAnswer: null, explanation: null, isCorrect: true },
    });

    if (result.status !== "ready") {
      throw new Error(`Expected the duel's result, got ${result.status}`);
    }

    expect(result.completion.checkpoint).toMatchObject({
      correct: 6,
      kind: "boss",
      passed: true,
      total: 6,
    });

    const first = result.completion.checkpoint?.answers[0];

    expect(first).toMatchObject({
      correctAnswer: await pickItemInBlock({ blockId: block.id, itemId: first?.itemId ?? "" }),
    });

    expect(result.completion.brainPower).toBeGreaterThanOrEqual(BRAIN_POWER_BONUS.stageFight);

    expect(
      result.completion.milestones.map((milestone) => [milestone.kind, milestone.key]),
    ).toStrictEqual(
      expect.arrayContaining([
        ["glasses", "star"],
        ["badge", `trapHunter:${boss.id}`],
      ]),
    );

    await expect(
      db.query.planItems.findFirst({ where: { id: boss.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "done" });

    await expect(
      db.query.learningEvents.findFirst({ where: { kind: "checkpoint", userId: user.id } }),
    ).resolves.toMatchObject({ correctAnswers: 6, lessonKind: "boss" });
  });

  it("ends once the shield breaks: won with questions left, it finishes at the duel's pass mark", async () => {
    const { boss } = await bossSetup();
    const { block, result } = await playCheckpoint({ count: 5, planItemId: boss.id, right: true });

    expect(block.checkpoint).toMatchObject({ passMark: 5 });
    expect(block.questions).toBe(6);

    expect(result).toMatchObject({
      completion: {
        checkpoint: { correct: 5, passMark: 5, passed: true, total: 5 },
        completedMissions: expect.arrayContaining(["challenge"]),
        missions: expect.arrayContaining([
          expect.objectContaining({ done: 1, kind: "challenge", status: "done", total: 1 }),
        ]),
      },
      status: "ready",
    });

    await expect(
      db.query.planItems.findFirst({ where: { id: boss.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("counts each question once toward breaking the shield", async () => {
    const { boss, user } = await bossSetup();
    const ref = await startBoss(boss.id);
    await startStudyBlock({ ...ref, input: {} });
    const [first] = await answerBlockInOrder({ ...ref, count: 4 });
    const detail = await getStudyBlock(ref);
    const questions = detail.status === "ready" ? detail.detail.questions : [];
    const [question] = questions;

    expect(first?.status).toBe("ready");

    await attemptFixture({
      itemId: question?.itemId,
      skillId: question?.skillId,
      studySessionId: ref.sessionId,
      userId: user.id,
    });

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toStrictEqual({
      status: "unanswered",
    });

    await Promise.all(
      questions
        .slice(4)
        .map(async (rest) =>
          answerStudyQuestion({
            ...ref,
            input: {
              answer: await pickItemInBlock({ ...ref, itemId: rest.itemId, right: false }),
              durationMs: 4000,
              itemId: rest.itemId,
            },
          }),
        ),
    );

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
      completion: { checkpoint: { correct: 4, passed: false, total: 6 } },
      status: "ready",
    });

    await expect(
      db.query.planItems.findFirst({ where: { id: boss.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });
  });

  it("ends once the shield can't break anymore: lost with questions left, it settles as a loss", async () => {
    const { boss, user } = await bossSetup();

    const { block, detail, result, session } = await playCheckpoint({
      count: 1,
      planItemId: boss.id,
      right: false,
    });

    expect(block.checkpoint).toMatchObject({ passMark: 5 });
    expect(block.questions).toBe(6);
    expect(result).toStrictEqual({ status: "unanswered" });

    const ref = { blockId: block.id, sessionId: session.id };
    const second = detail.status === "ready" ? detail.detail.questions[1] : undefined;

    const secondId = second?.itemId ?? "";

    await answerStudyQuestion({
      ...ref,
      input: {
        answer: await pickItemInBlock({ ...ref, itemId: secondId, right: false }),
        durationMs: 4000,
        itemId: secondId,
      },
    });

    const lost = await finishStudyBlock({ ...ref, input: {} });

    expect(lost).toMatchObject({
      completion: { checkpoint: { correct: 0, passMark: 5, passed: false, total: 2 } },
      status: "ready",
    });

    const review = lost.status === "ready" ? lost.completion.checkpoint?.answers : [];

    expect(review).toContainEqual(
      expect.objectContaining({
        givenAnswer: await pickItemInBlock({ ...ref, itemId: secondId, right: false }),
        isCorrect: false,
        itemId: secondId,
      }),
    );

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: { result: { answers: review } },
    });

    const milestones = lost.status === "ready" ? lost.completion.milestones : [];

    expect(
      milestones.filter((milestone) => milestone.kind === "badge" || milestone.kind === "glasses"),
    ).toStrictEqual([]);

    await expect(
      db.query.planItems.findFirst({ where: { id: boss.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(
      db.query.learningEvents.findFirst({ where: { kind: "checkpoint", userId: user.id } }),
    ).resolves.toMatchObject({ correctAnswers: 0, incorrectAnswers: 2, lessonKind: "boss" });

    const rematch = await startBoss(boss.id);

    expect(rematch.blockId).not.toBe(block.id);
  });

  it("judges a duel on the questions it can still ask when one was removed", async () => {
    const { boss, user } = await bossSetup();
    const ref = await startBoss(boss.id);
    await startStudyBlock({ ...ref, input: {} });
    const started = await getStudyBlock(ref);
    const asked = started.status === "ready" ? started.detail.questions : [];

    await db.delete(tables.items).where(eq(tables.items.id, foundRow(asked.at(-1)).itemId));

    const shortened = await getCheckpoint(ref.blockId);
    const view = shortened.status === "ready" ? shortened.checkpoint : null;

    expect([view?.passMark, view?.questions.length]).toStrictEqual([4, 5]);

    await expect(getStudyBlock(ref)).resolves.toMatchObject({
      detail: { block: { checkpoint: { passMark: 4 }, questions: 5 } },
    });

    await expect(getChallenge({ input: {}, planItemId: boss.id })).resolves.toMatchObject({
      challenge: { passMark: 4, questions: 5 },
    });

    const missQuestion = async (itemId = "") =>
      answerStudyQuestion({
        ...ref,
        input: {
          answer: await pickItemInBlock({ ...ref, itemId, right: false }),
          durationMs: 4000,
          itemId,
        },
      });

    await answerBlockInOrder({ ...ref, count: 3 });
    await missQuestion(asked[3]?.itemId);

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toStrictEqual({
      status: "unanswered",
    });

    await missQuestion(asked[4]?.itemId);
    const lost = await finishStudyBlock({ ...ref, input: {} });

    expect(lost).toMatchObject({
      completion: {
        checkpoint: { correct: 3, passMark: 4, passed: false, total: 5 },
        completedMissions: [],
        missions: expect.arrayContaining([
          expect.objectContaining({ done: 0, kind: "challenge", status: "todo", total: 1 }),
        ]),
      },
      status: "ready",
    });

    const milestones = lost.status === "ready" ? lost.completion.milestones : [];

    expect(
      milestones.filter((milestone) => milestone.kind === "badge" || milestone.kind === "glasses"),
    ).toStrictEqual([]);

    await expect(
      findLastCheckpointResult({ planItemId: boss.id, userId: user.id }),
    ).resolves.toMatchObject({ correct: 3, passed: false, total: 5 });

    await expect(loadMilestoneCounts(user.id)).resolves.toMatchObject({ stages: 0 });
  });

  it("keeps a lost duel lost when one of its answered questions is removed", async () => {
    const { boss } = await bossSetup();
    const ref = await startBoss(boss.id);
    await startStudyBlock({ ...ref, input: {} });
    const started = await getStudyBlock(ref);
    const questions = started.status === "ready" ? started.detail.questions : [];
    await answerBlockInOrder({ ...ref, count: 3 });

    await Promise.all(
      questions
        .slice(3, 5)
        .map(async (question) =>
          answerStudyQuestion({
            ...ref,
            input: {
              answer: await pickItemInBlock({ ...ref, itemId: question.itemId, right: false }),
              durationMs: 4000,
              itemId: question.itemId,
            },
          }),
        ),
    );

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
      completion: { checkpoint: { correct: 3, passed: false, total: 5 } },
      status: "ready",
    });

    await db.delete(tables.items).where(eq(tables.items.id, foundRow(questions[4]).itemId));
    const reopened = await getCheckpoint(ref.blockId);

    expect(reopened).toMatchObject({
      checkpoint: { result: { correct: 3, passed: false, total: 5 }, retry: "open" },
      status: "ready",
    });
  });

  it("asks about what its stage's lessons study when they go on with earlier skills", async () => {
    const user = await userFixture();

    const { plan, planItems, skills } = await sessionGoalFixture({
      itemsPerSkill: 5,
      lessons: 2,
      userId: user.id,
    });

    const lesson = await libraryLessonFixture({ title: "Skill 1, further" });

    const [boss] = await Promise.all([
      checkpointItemFixture({ kind: "boss", planId: plan.id, position: 4, stage: 2 }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skills[0]?.id ?? "" }),
      planItemFixture({
        kind: "lesson",
        lessonId: lesson.id,
        planId: plan.id,
        position: 3,
        stage: 2,
        status: "done",
        titleSnapshot: lesson.title,
      }),
      db
        .update(tables.planItems)
        .set({ status: "done" })
        .where(matching.planItems({ id: { in: planItems.map((item) => item.id) } })),
      planItemFixture({
        kind: "boss",
        planId: plan.id,
        position: 2,
        stage: 1,
        status: "done",
        titleSnapshot: "",
      }),
    ]);

    mockSession(user.id);
    const { blockId, sessionId } = await startBoss(boss.id);
    const row = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
    const block = await getStudyBlock({ blockId, sessionId });
    const payload = readBlockPayload(row);

    expect(block).toMatchObject({
      detail: { block: { checkpoint: { kind: "finalBoss" } } },
      status: "ready",
    });

    expect(payload.skillIds).toStrictEqual([skills[0]?.id]);
    expect(getBlockItemIds(payload)).toHaveLength(5);
  });
});
