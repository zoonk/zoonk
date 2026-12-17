import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import {
  SESSION_NOW,
  SESSION_TODAY,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { readBlockPayload, toBlockPayload } from "../sessions/block-payload";
import { type StudyAnswerResult } from "../sessions/contract";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getPassMark } from "./checkpoint-rules";
import { getCheckpoint } from "./get-checkpoint";

/** What an earlier release asked between two stages' fights. */
const SHORT_FIGHT_QUESTIONS = 5;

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
      userId: user.id,
    }),
    planItemFixture({ kind: "checkpoint", planId: plan.id }),
    Promise.all(
      Array.from({ length: SHORT_FIGHT_QUESTIONS }, () =>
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

describe("a short fight an earlier release started", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("reopens only its own picks, even when the same question appears again", async () => {
    const { answer, block, finish, questions, session, user } = await setup();
    const [first, second] = questions;

    if (!first || !second) {
      throw new Error("Expected two questions");
    }

    await answer(block.id, [false, false]);
    const result = await finish(block.id);
    const review = result.status === "ready" ? result.completion.checkpoint?.answers : [];

    expect(review).toMatchObject(
      [first, second].map((item) => ({
        givenAnswer: pickInBlock({ blockId: block.id, item, right: false }),
        isCorrect: false,
        itemId: item.id,
      })),
    );

    await attemptFixture({
      answer: pickInBlock({ blockId: block.id, item: first, right: true }),
      itemId: first.id,
      studySessionId: session.id,
      userId: user.id,
    });

    await expect(getCheckpoint(block.id)).resolves.toMatchObject({
      checkpoint: { result: { answers: review } },
    });

    await expect(finish(block.id)).resolves.toMatchObject({
      completion: { checkpoint: { answers: review } },
    });
  });

  it("keeps the exact typed miss and never fills missing history with a different attempt", async () => {
    const { block, questions, session, user } = await setup({ legacy: true });
    const skillId = questions[0]?.skillId;

    if (!skillId) {
      throw new Error("Expected a skill");
    }

    const items = await Promise.all(
      ["own", "blank", "other session", "other learner", "missing"].map((name) =>
        itemFixture({
          content: {
            acceptedAnswers: ["__init__"],
            context: null,
            keyPoints: ["Initializes an object"],
            question: `Which method initializes ${name}?`,
            sampleAnswer: "__init__",
          },
          format: "typed",
          skillId,
        }),
      ),
    );

    const other = await userFixture();

    const links = await Promise.all(
      items.map(async (item, index) => {
        const attempt = await attemptFixture({
          answer: { text: ["init", "  ", "elsewhere", "private", "removed"][index] ?? "" },
          isCorrect: false,
          itemId: item.id,
          studySessionId: index === 2 ? null : session.id,
          userId: index === 3 ? other.id : user.id,
        });

        return { attemptId: attempt.id, itemId: item.id };
      }),
    );

    const own = links[0];
    const missing = links.at(-1);

    if (!own || !missing) {
      throw new Error("Expected recorded answers");
    }

    await attemptFixture({
      answer: { text: "different" },
      itemId: own.itemId,
      studySessionId: session.id,
      userId: user.id,
    });

    await prisma.studySessionBlock.update({
      data: {
        finishedOn: SESSION_TODAY,
        payload: {
          ...readBlockPayload(block),
          checkpointAnswers: [
            { ...own, attemptId: missing.attemptId },
            ...links.slice(0, -1).toReversed(),
            { ...missing, attemptId: own.attemptId },
          ],
          itemIds: items.map(({ id }) => id),
        },
        status: "completed",
      },
      where: { id: block.id },
    });

    const reloaded = await getCheckpoint(block.id);
    const review = reloaded.status === "ready" ? reloaded.checkpoint.result?.answers : [];

    expect(review).toMatchObject([
      {
        correctAnswer: { text: "__init__" },
        givenAnswer: { text: "init" },
        isCorrect: false,
        itemId: own.itemId,
      },
      { correctAnswer: { text: "__init__" }, itemId: items[1]?.id },
    ]);

    expect(review?.[1]).not.toHaveProperty("givenAnswer");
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
