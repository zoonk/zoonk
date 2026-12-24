import { and, countRows, found, prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { answerBlockInOrder } from "../sessions/_test-utils/answer-block";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { getCheckpoint } from "./get-checkpoint";
import { startChallenge } from "./start-challenge";

async function startedBoss() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ lessons: 2, userId: user.id });

  await prisma.orm.public.PlanItem.where({ planId: fixture.plan.id }).updateAndCount({
    status: "done",
  });

  const boss = await checkpointItemFixture({ kind: "boss", planId: fixture.plan.id, position: 2 });
  mockSession(user.id);
  const started = await startChallenge({ input: { afterWriting: true }, planItemId: boss.id });

  if (started.status !== "ready") {
    throw new Error(`Expected a started challenge, got ${started.status}`);
  }

  const { blockId, sessionId } = started.destination;
  const row = await prisma.orm.public.StudySessionBlock.where({ id: blockId }).firstOrThrow();

  return {
    ...fixture,
    boss,
    itemIds: getBlockItemIds(readBlockPayload(row)),
    ref: { blockId, sessionId },
    user,
  };
}

describe("challenge recovery after question removal", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ends an empty duel without a verdict or reward and can start again the next day", async () => {
    const { boss, itemIds, ref, skills, user } = await startedBoss();
    await prisma.orm.public.Item.where((item) => item.id.in(itemIds)).deleteAndCount();

    await found(
      prisma.orm.public.StudySession.where({ id: ref.sessionId }).updateAll({
        missions: {
          picks: [
            { anchor: { blockKind: "practice" }, done: 1, kind: "practice", total: 1 },
            { anchor: { planItemId: boss.id }, kind: "challenge", total: 1 },
          ],
          version: 1,
        },
      }),
    );

    const finished = await finishStudyBlock({ ...ref, input: {} });

    expect(finished).toMatchObject({
      completion: { brainPower: 0, checkpoint: null, correct: 0, milestones: [], total: 0 },
      status: "ready",
    });

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: ref.blockId }).firstOrThrow(),
    ).resolves.toMatchObject({ brainPower: 0, status: "skipped" });

    await expect(
      prisma.orm.public.PlanItem.where({ id: boss.id }).firstOrThrow(),
    ).resolves.toMatchObject({ status: "todo" });

    await expect(
      countRows(
        prisma.orm.public.LearningEvent.where((row) =>
          and(row.kind.in(["checkpoint", "mock"]), row.userId.eq(user.id)),
        ),
      ),
    ).resolves.toBe(0);

    await expect(getCheckpoint(ref.blockId)).resolves.toMatchObject({
      checkpoint: { result: null, retry: null, status: "skipped" },
    });

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
      completion: { brainPower: 0, checkpoint: null, total: 0 },
      status: "ready",
    });

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + MS_PER_DAY));

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toStrictEqual({
      status: "questionsNeeded",
    });

    await Promise.all(
      skills.flatMap((skill) =>
        Array.from({ length: 5 }, () =>
          itemFixture({ content: choiceItemContent(), skillId: skill.id }),
        ),
      ),
    );

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toMatchObject({
      destination: { blockId: expect.any(String) },
      status: "ready",
    });
  });

  it("resumes an empty challenge whose end committed before the response failed", async () => {
    const { itemIds, ref } = await startedBoss();
    const row = await prisma.orm.public.StudySessionBlock.where({ id: ref.blockId }).firstOrThrow();
    await prisma.orm.public.Item.where((item) => item.id.in(itemIds)).deleteAndCount();

    await found(
      prisma.orm.public.StudySessionBlock.where({ id: ref.blockId }).updateAll({
        payload: { ...readBlockPayload(row), checkpointAbandoned: true },
        status: "skipped",
      }),
    );

    await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
      completion: { brainPower: 0, checkpoint: null, total: 0 },
      status: "ready",
    });
  });

  it.each([
    { deleteAnswered: false, right: true },
    { deleteAnswered: true, right: false },
  ])(
    "judges the asked question when questions vanish (right $right, answered removed $deleteAnswered)",
    async ({ deleteAnswered, right }) => {
      const { itemIds, ref } = await startedBoss();
      await answerBlockInOrder({ ...ref, count: 1, right });

      await prisma.orm.public.Item.where((row) =>
        row.id.in(deleteAnswered ? itemIds : itemIds.slice(1)),
      ).deleteAndCount();

      await expect(finishStudyBlock({ ...ref, input: {} })).resolves.toMatchObject({
        completion: {
          checkpoint: { correct: right ? 1 : 0, passMark: 1, passed: right, total: 1 },
        },
        status: "ready",
      });
    },
  );
});
