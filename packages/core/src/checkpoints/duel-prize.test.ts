import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { answerBlockInOrder } from "../sessions/_test-utils/answer-block";
import {
  SESSION_NOW,
  SESSION_TODAY,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { toBlockPayload } from "../sessions/block-payload";
import { BRAIN_POWER_BONUS, type CheckpointKind } from "../sessions/brain-power";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import { SHORT_TRICKSTER_QUESTIONS, getPassMark } from "./checkpoint-rules";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

const TOMORROW = new Date(SESSION_TODAY.getTime() + MS_PER_DAY);
const TOMORROW_NOW = new Date(SESSION_NOW.getTime() + MS_PER_DAY);
const PASS_MARK = getPassMark(SHORT_TRICKSTER_QUESTIONS);

async function openedDuels(kind: CheckpointKind) {
  const user = await userFixture();

  const { goal, plan, skills } = await sessionGoalFixture({
    challengesDone: true,
    userId: user.id,
  });

  const skill = skills[0];

  if (!skill) {
    throw new Error("Expected a learned skill");
  }

  const skillId = skill.id;
  const weekly = kind === "weekly";

  const [item, questions] = await Promise.all([
    planItemFixture({
      facts: {
        minutes: 8,
        parts: { checkpoint: 8, practice: 0, unwritten: 0, written: 0 },
        schemaVersion: 1,
        skillIds: [skillId],
        ...(weekly && { weeklyActivity: "trickster" }),
      },
      kind: weekly ? "checkpoint" : "boss",
      planId: plan.id,
    }),
    Promise.all(
      Array.from({ length: SHORT_TRICKSTER_QUESTIONS }, () =>
        itemFixture({ content: choiceItemContent(), skillId }),
      ),
    ),
  ]);

  async function open({ localDate, startedAt }: { localDate: Date; startedAt: Date }) {
    const session = await studySessionFixture({
      goalId: goal.id,
      localDate,
      startedAt,
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      estimatedMinutes: 8,
      kind: "checkpoint",
      payload: toBlockPayload({
        checkpoint: {
          kind,
          mock: false,
          passMark: PASS_MARK,
          phase: weekly ? null : 0,
          rematch: false,
          timeLimitMinutes: null,
          ...(weekly && { weeklyActivity: "trickster" as const }),
        },
        itemIds: questions.map(({ id }) => id),
        planItemId: item.id,
        skillIds: [skillId],
      }),
      sessionId: session.id,
      startedAt,
      status: "active",
    });

    return { blockId: block.id, sessionId: session.id };
  }

  mockSession(user.id);
  const older = await open({ localDate: SESSION_TODAY, startedAt: SESSION_NOW });

  await expect(answerBlockInOrder({ ...older, count: 1 })).resolves.toMatchObject([
    { status: "ready" },
  ]);

  vi.setSystemTime(TOMORROW_NOW);

  if (!weekly) {
    return {
      item,
      newer: await open({ localDate: TOMORROW, startedAt: TOMORROW_NOW }),
      older,
      user,
    };
  }

  const start = await startChallenge({ input: { timeZone: "UTC" }, planItemId: item.id });

  if (start.status !== "ready") {
    throw new Error(`Expected tomorrow's fight to open, got ${start.status}`);
  }

  expect(start.destination.blockId).not.toBe(older.blockId);

  return { item, newer: start.destination, older, user };
}

async function win({ blockId, sessionId }: { blockId: string; sessionId: string }) {
  await expect(answerBlockInOrder({ blockId, count: PASS_MARK, sessionId })).resolves.toMatchObject(
    Array.from({ length: PASS_MARK }, () => ({ status: "ready" })),
  );

  const result = await finishStudyBlock({ blockId, input: { timeZone: "UTC" }, sessionId });

  if (result.status !== "ready") {
    throw new Error(`Expected the fight's result, got ${result.status}`);
  }

  expect(result.completion.checkpoint).toMatchObject({ passed: true });

  return result.completion;
}

describe("a Trickster prize with open fights on two days", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it.each([{ kind: "boss", prize: BRAIN_POWER_BONUS.phaseBoss }] as const)(
    "only pays the $kind win prize once",
    async ({ kind, prize }) => {
      const { item, newer, older, user } = await openedDuels(kind);
      const first = await win(newer);

      await expect(prisma.planItem.findUnique({ where: { id: item.id } })).resolves.toMatchObject({
        status: "done",
      });

      vi.setSystemTime(new Date(TOMORROW_NOW.getTime() + 60_000));
      const second = await win(older);

      await prisma.milestone.create({
        data: {
          earnedAt: new Date(),
          key: `trapHunter:${crypto.randomUUID()}`,
          kind: "badge",
          userId: user.id,
        },
      });

      await expect(getStudyBlockStory(newer)).resolves.toMatchObject({
        status: "ready",
        story: {
          beats: expect.arrayContaining([
            expect.objectContaining({ kind: "duelOutcome", prizeBrainPower: prize, wins: 1 }),
          ]),
        },
      });

      const events = await prisma.learningEvent.findMany({
        orderBy: { endedAt: "asc" },
        select: { brainPower: true },
        where: { kind: "checkpoint", userId: user.id },
      });

      expect(events).toHaveLength(2);

      expect(first.story?.beats[0]).toMatchObject({
        badgeId: expect.any(String),
        brainPower: events[0]?.brainPower,
        kind: "duelOutcome",
        outcome: "won",
        prizeBrainPower: prize,
        wins: 1,
      });

      await expect(getCheckpoint(newer.blockId)).resolves.toMatchObject({
        checkpoint: { result: { brainPower: events[0]?.brainPower, prizeBrainPower: prize } },
      });

      expect(events[0]?.brainPower).toBeGreaterThan(prize);
      expect(events[1]?.brainPower).toBeGreaterThan(0);
      expect(events[1]?.brainPower).toBeLessThan(prize);

      expect(second.story?.beats[0]).toMatchObject({
        brainPower: events[1]?.brainPower,
        kind: "done",
        taskKind: "checkpoint",
      });

      await expect(getCheckpoint(older.blockId)).resolves.toMatchObject({
        checkpoint: {
          result: { passed: true },
          retry: null,
          reward: {
            badge: false,
            brainPower: events[1]?.brainPower,
            glasses: null,
            phaseComplete: false,
          },
        },
        status: "ready",
      });
    },
  );
});
