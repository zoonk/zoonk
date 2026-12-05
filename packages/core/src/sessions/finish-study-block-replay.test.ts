import { prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { trackServerEvent } from "../analytics/server";
import * as sessionState from "./_utils/capture-snapshot";
import { answerStudyQuestion } from "./answer-study-question";
import { type BlockPayload, toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlockStory } from "./get-study-block-story";

const NOTHING = { energy: null, level: null };

const BOSS: BlockPayload["checkpoint"] = {
  kind: "boss",
  mock: false,
  passMark: 1,
  phase: 0,
  rematch: false,
  timeLimitMinutes: null,
};

const PRACTICE_MISSION = {
  picks: [{ anchor: { blockKind: "practice" }, kind: "practice", total: 1 }],
  version: 1,
};

async function setup(
  checkpoint: BlockPayload["checkpoint"],
  { last = false, missions }: { last?: boolean; missions?: typeof PRACTICE_MISSION } = {},
) {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

  const session = await studySessionFixture({
    missions,
    startedAt: new Date(),
    status: "active",
    userId: user.id,
  });

  const [block] = await Promise.all([
    studySessionBlockFixture({
      kind: checkpoint ? "checkpoint" : "practice",
      payload: toBlockPayload({ checkpoint, itemIds: [item.id] }),
      position: 0,
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    }),
    last ? null : studySessionBlockFixture({ kind: "learn", position: 1, sessionId: session.id }),
  ]);

  mockSession(user.id);

  await expect(
    answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item }),
        durationMs: 1000,
        itemId: item.id,
      },
      sessionId: session.id,
    }),
  ).resolves.toMatchObject({ status: "ready" });

  const finish = () =>
    finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });

  return { block, finish, session, user };
}

function markCeremoniesShown(userId: string) {
  return prisma.milestone.updateMany({ data: { shownAt: new Date() }, where: { userId } });
}

async function readPaid({ block, user }: Awaited<ReturnType<typeof setup>>) {
  const [progress, saved, events, milestones] = await Promise.all([
    prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } }),
    prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
    prisma.learningEvent.count({ where: { userId: user.id } }),
    prisma.milestone.count({ where: { userId: user.id } }),
  ]);

  return {
    blockBrainPower: saved.brainPower,
    energy: progress.currentEnergy,
    events,
    milestones,
    totalBrainPower: progress.totalBrainPower,
  };
}

describe("finishing a block that already finished", () => {
  it.each([
    { checkpoint: null, event: null, name: "practice block" },
    {
      checkpoint: BOSS,
      event: { name: "Boss Finished", properties: { boss: "phase", passed: true } },
      name: "boss duel",
    },
    {
      checkpoint: { ...BOSS, kind: "finalBoss" as const },
      event: { name: "Boss Finished", properties: { boss: "final", passed: true } },
      name: "final boss duel",
    },
    {
      checkpoint: { ...BOSS, kind: "weekly" as const },
      event: { name: "Big Challenge Finished", properties: { correct: 1, questions: 1 } },
      name: "weekly duel",
    },
  ])("returns the $name's moment again, paying nothing twice", async ({ checkpoint, event }) => {
    const flush = runDeferredWork();
    const day = await setup(checkpoint);
    const first = await day.finish();

    expect(first).toMatchObject({
      completion: { brainPower: expect.any(Number), sessionCompleted: false },
      status: "ready",
    });

    await flush();

    expect(
      vi
        .mocked(trackServerEvent)
        .mock.calls.map(([sent]) => ({ name: sent.name, properties: sent.properties }))
        .filter((sent) => sent.name === "Boss Finished" || sent.name === "Big Challenge Finished"),
    ).toStrictEqual(event ? [event] : []);

    const paid = await readPaid(day);

    expect(paid.blockBrainPower).toBeGreaterThan(0);

    await markCeremoniesShown(day.user.id);
    const sent = vi.mocked(trackServerEvent).mock.calls.length;
    const retried = await day.finish();

    if (first.status !== "ready" || retried.status !== "ready") {
      throw new Error("Both finishes should return completions");
    }

    const { story: before, ...firstCompletion } = first.completion;
    const { story: after, ...retriedCompletion } = retried.completion;

    expect(retriedCompletion).toStrictEqual({
      ...firstCompletion,
      ceremony: null,
      milestones: [],
      reached: NOTHING,
    });

    expect(after?.beats.map(({ id }) => id)).toStrictEqual(before?.beats.map(({ id }) => id));

    await flush();

    expect(vi.mocked(trackServerEvent)).toHaveBeenCalledTimes(sent);
    await expect(readPaid(day)).resolves.toStrictEqual(paid);
  });

  it("returns one stored story when two finishes run concurrently", async () => {
    const day = await setup(null, { missions: PRACTICE_MISSION });
    const [first, second] = await Promise.all([day.finish(), day.finish()]);

    expect(first).toMatchObject({ completion: { story: expect.any(Object) }, status: "ready" });
    expect(second).toMatchObject({ completion: { story: expect.any(Object) }, status: "ready" });

    if (first.status !== "ready" || second.status !== "ready") {
      throw new Error("Both finishes should return completions");
    }

    expect(first.completion.story).toStrictEqual(second.completion.story);

    const saved = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: day.block.id } });
    const story = first.completion.story;

    expect(saved.payload).toMatchObject({ story });

    await expect(
      getStudyBlockStory({ blockId: day.block.id, sessionId: day.session.id }),
    ).resolves.toStrictEqual({ status: "ready", story });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: day.block.id } }),
    ).resolves.toStrictEqual(saved);

    const paid = await readPaid(day);

    expect(paid.totalBrainPower).toBe(BigInt(first.completion.brainPower));
  });

  it("keeps earned Brain Power, a belt crossing and recorded time on a lost duel", async () => {
    freezeClock();
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

    const items = await Promise.all(
      Array.from({ length: 3 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skill.id }),
      ),
    );

    const now = new Date();

    const session = await studySessionFixture({
      startedAt: now,
      status: "active",
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      estimatedMinutes: 6,
      kind: "checkpoint",
      payload: toBlockPayload({
        checkpoint: { ...BOSS, passMark: 2 },
        itemIds: items.map(({ id }) => id),
      }),
      sessionId: session.id,
      startedAt: new Date(now.getTime() - 360_000),
      status: "active",
    });

    await prisma.userProgress.upsert({
      create: { totalBrainPower: 2499n, userId: user.id },
      update: { totalBrainPower: 2499n },
      where: { userId: user.id },
    });

    mockSession(user.id);

    const first = items[0];

    if (!first) {
      throw new Error("Expected answers for the duel");
    }

    await answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item: first }),
        durationMs: 1,
        itemId: first.id,
      },
      sessionId: session.id,
    });

    await items
      .slice(1)
      .reduce<Promise<unknown>>(
        (previous, item) =>
          previous.then(() =>
            answerStudyQuestion({
              blockId: block.id,
              input: { answer: { dontKnow: true }, durationMs: 1, itemId: item.id },
              sessionId: session.id,
            }),
          ),
        Promise.resolve(),
      );

    await expect(
      finishStudyBlock({ blockId: block.id, input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({
      completion: {
        story: {
          beats: [
            expect.objectContaining({
              badgeId: null,
              brainPower: 2,
              kind: "duelOutcome",
              outcome: "lost",
              seconds: 360,
            }),
            expect.objectContaining({ color: "yellow", kind: "level" }),
            expect.objectContaining({ kind: "milestone", milestoneKind: "belt" }),
          ],
        },
      },
      status: "ready",
    });
  });

  it("rejects another learner's completion ID and ignores claimed reward fields", async () => {
    const day = await setup(null);
    const outsider = await userFixture();
    mockSession(outsider.id);

    await expect(day.finish()).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      getStudyBlockStory({ blockId: day.block.id, sessionId: day.session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(day.user.id);
    const input = { brainPower: 999_999, correct: 99, story: { version: 1 }, timeZone: "UTC" };

    await expect(
      finishStudyBlock({ blockId: day.block.id, input, sessionId: day.session.id }),
    ).resolves.toMatchObject({
      completion: { story: { beats: [{ brainPower: 2, correct: 1, kind: "done" }] } },
      status: "ready",
    });
  });

  it("says again which missions it completed and that it paid the day's bonus", async () => {
    const flush = runDeferredWork();
    const day = await setup(null, { missions: PRACTICE_MISSION });
    const first = await day.finish();

    expect(first).toMatchObject({
      completion: { completedMissions: ["practice"], fullMeal: { bonus: 50, paid: true } },
      status: "ready",
    });

    await flush();

    expect(vi.mocked(trackServerEvent)).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Mission Completed",
        properties: { full_meal: true, mission: "practice" },
      }),
    );

    const retried = await day.finish();

    if (first.status !== "ready" || retried.status !== "ready") {
      throw new Error("Both finishes should return completions");
    }

    const { story: before, ...firstCompletion } = first.completion;
    const { story: after, ...retriedCompletion } = retried.completion;

    expect(retriedCompletion).toStrictEqual({
      ...firstCompletion,
      ceremony: null,
      milestones: [],
      reached: NOTHING,
    });

    expect(after?.beats.map(({ id }) => id)).toStrictEqual(before?.beats.map(({ id }) => id));
  });

  it("keeps the missions it completed when the session's end failed after they settled", async () => {
    const day = await setup(null, { last: true, missions: PRACTICE_MISSION });

    const failedEnd = vi
      .spyOn(sessionState, "measureSessionState")
      .mockRejectedValueOnce(new Error("Session end interrupted"));

    try {
      await expect(day.finish()).rejects.toThrow("Session end interrupted");
    } finally {
      failedEnd.mockRestore();
    }

    await expect(day.finish()).resolves.toMatchObject({
      completion: {
        completedMissions: ["practice"],
        fullMeal: { bonus: 50, paid: true },
        sessionCompleted: true,
        story: {
          beats: [
            expect.objectContaining({ kind: "done" }),
            expect.objectContaining({ bonus: { amount: 50, paid: true }, kind: "missions" }),
          ],
        },
      },
      status: "ready",
    });
  });

  it("says the belt level and the tenth of Energy it reached, with its ceremony until it's shown", async () => {
    const day = await setup(null, { missions: PRACTICE_MISSION });

    const progress = { currentEnergy: 79.9, lastActiveAt: new Date(), totalBrainPower: 2490n };

    await prisma.userProgress.upsert({
      create: { ...progress, userId: day.user.id },
      update: progress,
      where: { userId: day.user.id },
    });

    vi.mocked(revalidateTag).mockClear();

    await expect(day.finish()).resolves.toMatchObject({
      completion: {
        ceremony: { key: "yellow", kind: "belt" },
        reached: { energy: 80, level: { color: "yellow", level: 1 } },
      },
      status: "ready",
    });

    // Expiring tags from the finish would draw the session again over the moment and its ceremony.
    expect(revalidateTag).not.toHaveBeenCalled();

    await expect(day.finish()).resolves.toMatchObject({
      completion: { ceremony: { key: "yellow", kind: "belt" }, reached: NOTHING },
    });

    await markCeremoniesShown(day.user.id);

    await expect(day.finish()).resolves.toMatchObject({
      completion: { ceremony: null, reached: NOTHING },
    });
  });

  it("doesn't celebrate Max Energy again for a learner already at it", async () => {
    const day = await setup(null);
    const progress = { currentEnergy: 100, lastActiveAt: new Date(), totalBrainPower: 10n };

    await prisma.userProgress.upsert({
      create: { ...progress, userId: day.user.id },
      update: progress,
      where: { userId: day.user.id },
    });

    await expect(day.finish()).resolves.toMatchObject({
      completion: { reached: { energy: null } },
      status: "ready",
    });
  });

  it("tells two finishes at once the same missions and bonus", async () => {
    const day = await setup(null, { missions: PRACTICE_MISSION });
    const finishes = await Promise.all([day.finish(), day.finish()]);

    const moments = finishes.flatMap((finish) =>
      finish.status === "ready" ? [finish.completion] : [],
    );

    expect(moments.length).toBeGreaterThan(0);

    for (const moment of moments) {
      expect(moment).toMatchObject({
        completedMissions: ["practice"],
        fullMeal: { bonus: 50, paid: true },
      });
    }
  });
});
