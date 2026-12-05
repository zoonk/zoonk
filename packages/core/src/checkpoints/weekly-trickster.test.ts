import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { listeningSetFixture } from "@zoonk/testing/fixtures/listening";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { getGoalPreparation } from "../preparation/get-goal-preparation";
import {
  SESSION_NOW,
  SESSION_TODAY,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { toBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { type StudyAnswerResult } from "../sessions/contract";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import { WEEKLY_TRICKSTER_QUESTIONS, getPassMark } from "./checkpoint-rules";
import { getChallenge } from "./get-challenge";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

async function setup({ legacy = false }: { legacy?: boolean } = {}) {
  const user = await userFixture();
  const { goal, plan, skills } = await sessionGoalFixture({ userId: user.id });
  const skill = skills[0];

  if (!skill) {
    throw new Error("Expected a learned skill");
  }

  const [session, item, questions] = await Promise.all([
    studySessionFixture({
      goalId: goal.id,
      localDate: SESSION_TODAY,
      startedAt: SESSION_NOW,
      status: "active",
      userId: user.id,
    }),
    planItemFixture({ kind: "checkpoint", planId: plan.id, scheduledFor: SESSION_TODAY }),
    Promise.all(
      Array.from({ length: WEEKLY_TRICKSTER_QUESTIONS }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
      ),
    ),
  ]);

  const block = await studySessionBlockFixture({
    estimatedMinutes: 8,
    kind: "checkpoint",
    payload: toBlockPayload({
      checkpoint: {
        kind: "weekly",
        mock: false,
        passMark: getPassMark(questions.length),
        phase: null,
        rematch: false,
        timeLimitMinutes: null,
        ...(legacy ? {} : { weeklyActivity: "trickster" as const }),
      },
      itemIds: questions.map(({ id }) => id),
      planItemId: item.id,
      skillIds: [skill.id],
    }),
    sessionId: session.id,
    startedAt: SESSION_NOW,
    status: "active",
  });

  mockSession(user.id);

  function answer(blockId: string, verdicts: readonly boolean[]) {
    return verdicts.reduce(async (previous, right, index) => {
      const answers = await previous;
      const question = questions[index];

      if (!question) {
        throw new Error("Expected a question for the answer");
      }

      const result = await answerStudyQuestion({
        blockId,
        input: {
          answer: pickInBlock({ blockId, item: question, right }),
          durationMs: 1000,
          itemId: question.id,
        },
        sessionId: session.id,
      });

      expect(result).toMatchObject({ status: "ready" });

      return [...answers, result];
    }, Promise.resolve<StudyAnswerResult[]>([]));
  }

  const finish = (blockId: string) =>
    finishStudyBlock({ blockId, input: { timeZone: "UTC" }, sessionId: session.id });

  return { answer, block, finish, item, questions, session, user };
}

describe("the weekly Trickster", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("keeps earnings on loss and admits one rematch for two simultaneous starts", async () => {
    const { answer, block, finish, item, questions, session, user } = await setup();
    await answer(block.id, [true, false, false]);

    const first = await finish(block.id);

    expect(first).toMatchObject({
      completion: {
        checkpoint: { correct: 1, passed: false, total: 3, weeklyActivity: "trickster" },
        story: {
          beats: [
            { brainPower: 2, kind: "duelOutcome", outcome: "lost", passMark: 4 },
            { key: "aviator", kind: "milestone", milestoneKind: "glasses" },
          ],
        },
      },
      status: "ready",
    });

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: {
        result: { correct: 1, passed: false, total: 3 },
        retry: "open",
        weeklyActivity: "trickster",
      },
    });

    if (!session.goalId) {
      throw new Error("Expected a goal for the fight");
    }

    await expect(getGoalPreparation(session.goalId)).resolves.toMatchObject({
      preparation: { components: { mocks: { activity: "trickster", taken: 1 } } },
      status: "ready",
    });

    await expect(
      getChallenge({ input: { timeZone: "UTC" }, planItemId: item.id }),
    ).resolves.toMatchObject({
      challenge: { passMark: 4, rematch: true, status: "ready", weeklyActivity: "trickster" },
      status: "ready",
    });

    const start = () => startChallenge({ input: { timeZone: "UTC" }, planItemId: item.id });
    const [rematch, replay] = await Promise.all([start(), start()]);

    expect(rematch).toMatchObject({ destination: { sessionId: session.id }, status: "ready" });
    expect(replay).toStrictEqual(rematch);

    if (rematch.status !== "ready") {
      throw new Error("Expected the rematch to open");
    }

    const blockId = rematch.destination.blockId;

    expect(blockId).not.toBe(block.id);

    await expect(
      prisma.studySessionBlock.count({ where: { kind: "checkpoint", sessionId: session.id } }),
    ).resolves.toBe(2);

    await expect(getCheckpoint(blockId)).resolves.toMatchObject({
      checkpoint: { answeredQuestions: [], passMark: 4, result: null },
    });

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 60_000));
    await answer(blockId, [true, true, true, true]);

    const [won, duplicate] = await Promise.all([finish(blockId), finish(blockId)]);

    expect(won).toMatchObject({
      completion: { checkpoint: { correct: 4, passed: true, total: 4 }, netScore: null },
      status: "ready",
    });

    if (won.status !== "ready" || duplicate.status !== "ready") {
      throw new Error("Expected the win and its replay");
    }

    const review = won.completion.checkpoint?.answers;
    const winningAnswers = questions.slice(0, 4).map(({ id }) => ({ isCorrect: true, itemId: id }));

    expect(review).toHaveLength(winningAnswers.length);

    expect(review?.map(({ isCorrect, itemId }) => ({ isCorrect, itemId }))).toStrictEqual(
      expect.arrayContaining(winningAnswers),
    );

    expect(duplicate.completion.checkpoint?.answers).toStrictEqual(review);

    expect(won.completion.story?.beats[0]).toMatchObject({
      answered: 4,
      badgeId: expect.any(String),
      correct: 4,
      kind: "duelOutcome",
      outcome: "won",
      passMark: 4,
    });

    expect(duplicate.completion.story).toStrictEqual(won.completion.story);

    await expect(getStudyBlockStory({ blockId, sessionId: session.id })).resolves.toStrictEqual({
      status: "ready",
      story: won.completion.story,
    });

    await expect(getCheckpoint(blockId)).resolves.toMatchObject({
      checkpoint: {
        answeredQuestions: expect.arrayContaining(winningAnswers),
        result: { correct: 4, passed: true, total: 4 },
      },
    });

    await expect(getGoalPreparation(session.goalId)).resolves.toMatchObject({
      preparation: { components: { mocks: { activity: "trickster", taken: 1, value: 1 } } },
      status: "ready",
    });

    await expect(
      getChallenge({ input: { timeZone: "UTC" }, planItemId: item.id }),
    ).resolves.toMatchObject({ challenge: { rematch: false, status: "done" }, status: "ready" });

    const events = await prisma.learningEvent.findMany({
      orderBy: { endedAt: "asc" },
      where: { kind: "checkpoint", lessonKind: "weeklyTrickster", userId: user.id },
    });

    expect(events).toHaveLength(2);
    expect(events[0]?.brainPower).toBe(2);
    expect(events[1]?.brainPower).toBeGreaterThanOrEqual(BRAIN_POWER_BONUS.weeklyChallenge);

    await expect(prisma.planItem.findUnique({ where: { id: item.id } })).resolves.toMatchObject({
      status: "done",
    });
  });

  it("keeps a rematch recording's transcript hidden until its questions are answered again", async () => {
    const { answer, block, finish, item, questions } = await setup();
    const audio = await mediaAssetFixture({ durationMs: 40_000, kind: "audio" });
    const recording = await listeningSetFixture({ mediaAssetId: audio.id });
    const recordingQuestions = questions.slice(0, 3);

    await Promise.all(
      recordingQuestions.map(({ id }, setPosition) =>
        prisma.item.update({ data: { setId: recording.id, setPosition }, where: { id } }),
      ),
    );

    await answer(block.id, [true, false, false]);

    await expect(finish(block.id)).resolves.toMatchObject({
      completion: { checkpoint: { passed: false } },
      status: "ready",
    });

    const rematch = await startChallenge({ input: { timeZone: "UTC" }, planItemId: item.id });

    if (rematch.status !== "ready") {
      throw new Error("Expected the rematch to open");
    }

    const answers = await answer(rematch.destination.blockId, [true, true, true]);

    expect(answers).toMatchObject([
      { feedback: { transcript: null } },
      { feedback: { transcript: null } },
      { feedback: { transcript: expect.any(Array) } },
    ]);
  });

  it("awards the Aviator glasses for a first weekly win, once", async () => {
    const { answer, block, finish, user } = await setup();

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: { reward: { glasses: "aviator" } },
    });

    await answer(block.id, [true, true, true, true]);
    const first = await finish(block.id);
    const again = await finish(block.id);

    expect(first).toMatchObject({
      completion: {
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({ key: "aviator", kind: "milestone" }),
          ]),
        },
      },
    });

    expect(again).toMatchObject({
      completion: {
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({ key: "aviator", kind: "milestone" }),
          ]),
        },
      },
    });

    await expect(
      prisma.milestone.count({ where: { key: "aviator", kind: "glasses", userId: user.id } }),
    ).resolves.toBe(1);
  });

  it("finishes a saved legacy quiz with its original completion bonus and story", async () => {
    const { answer, block, finish, item } = await setup({ legacy: true });
    await answer(block.id, [true, false, false]);

    await expect(finish(block.id)).resolves.toMatchObject({ status: "unanswered" });

    await answer(block.id, [true, false, false, false, false]);

    await expect(finish(block.id)).resolves.toMatchObject({
      completion: {
        checkpoint: { passed: false, total: 5 },
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({ brainPower: 302, kind: "done" }),
          ]),
        },
      },
      status: "ready",
    });

    await expect(prisma.planItem.findUnique({ where: { id: item.id } })).resolves.toMatchObject({
      status: "done",
    });
  });
});
