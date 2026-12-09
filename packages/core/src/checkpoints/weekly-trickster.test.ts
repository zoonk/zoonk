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
import { getPathGoalPreparation } from "../preparation/get-goal-preparation";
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
