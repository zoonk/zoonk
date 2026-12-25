import { db, eq, foundRow, tables } from "@zoonk/db";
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
import { getCheckpoint } from "../checkpoints/get-checkpoint";
import { answerStudyQuestion } from "./answer-study-question";
import { type BlockPayload, readBlockPayload, toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlockStory } from "./get-study-block-story";
import { settleOwedSessionDay } from "./settle-owed-session-day";
import { doneBeat } from "./story-facts";

const NOTHING = { energy: null, level: null };

const BOSS: BlockPayload["checkpoint"] = {
  kind: "boss",
  mock: false,
  passMark: 1,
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

  const session = await studySessionFixture({ missions, userId: user.id });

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
  return db
    .update(tables.milestones)
    .set({ shownAt: new Date() })
    .where(eq(tables.milestones.userId, userId));
}

async function readPaid({ block, user }: Awaited<ReturnType<typeof setup>>) {
  const [progress, saved, events, milestones] = await Promise.all([
    db.query.userProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id)),
    db.$count(tables.milestones, eq(tables.milestones.userId, user.id)),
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
      event: { name: "Boss Finished", properties: { boss: "stage", passed: true } },
      name: "boss duel",
    },
  ])("returns the $name's moment again, paying nothing twice", async ({ checkpoint, event }) => {
    const flush = runDeferredWork();
    const day = await setup(checkpoint);
    const first = await day.finish();

    expect(first).toMatchObject({
      completion: { brainPower: expect.any(Number) },
      status: "ready",
    });

    await flush();

    expect(
      vi
        .mocked(trackServerEvent)
        .mock.calls.map(([sent]) => ({ name: sent.name, properties: sent.properties }))
        .filter((sent) => sent.name === "Boss Finished"),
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

    const saved = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: day.block.id } }),
    );

    const story = first.completion.story;

    expect(saved.payload).toMatchObject({ story });

    await expect(
      getStudyBlockStory({ blockId: day.block.id, sessionId: day.session.id }),
    ).resolves.toStrictEqual({ status: "ready", story });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: day.block.id } }).then(foundRow),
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

    const session = await studySessionFixture({ userId: user.id });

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

    await db
      .insert(tables.userProgress)
      .values({ totalBrainPower: 2499n, userId: user.id })
      .onConflictDoUpdate({ set: { totalBrainPower: 2499n }, target: tables.userProgress.userId });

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
            }),
            expect.objectContaining({ kind: "week" }),
            expect.objectContaining({ color: "yellow", kind: "level" }),
            expect.objectContaining({
              beltStartBrainPower: 2500,
              key: "yellow",
              kind: "milestone",
              milestoneKind: "belt",
            }),
          ],
        },
      },
      status: "ready",
    });

    const saved = await getCheckpoint(block.id);

    expect(saved.status === "ready" && saved.checkpoint.result).toMatchObject({
      brainPower: 2,
      passed: false,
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
      completion: {
        story: { beats: [{ brainPower: 2, correct: 1, kind: "done" }, { kind: "week" }] },
      },
      status: "ready",
    });
  });

  it("says the belt level and the tenth of Energy it reached, with its ceremony until it's shown", async () => {
    const day = await setup(null, { missions: PRACTICE_MISSION });

    const progress = { currentEnergy: 79.9, lastActiveAt: new Date(), totalBrainPower: 2499n };

    await db
      .insert(tables.userProgress)
      .values({ ...progress, userId: day.user.id })
      .onConflictDoUpdate({ set: progress, target: tables.userProgress.userId });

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
});

describe(settleOwedSessionDay, () => {
  it("recovers the saved story once", async () => {
    const user = await userFixture();
    const session = await studySessionFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      completedAt: new Date(),
      kind: "practice",
      sessionId: session.id,
      status: "completed",
    });

    const opening = doneBeat({
      brainPower: 1,
      completionId: block.id,
      correct: 1,
      taskKind: "practice",
      total: 1,
    });

    await db
      .update(tables.studySessionBlocks)
      .set({
        payload: toBlockPayload({
          storyFacts: {
            brainPower: { after: 2499, before: 2498 },
            energy: { after: 0, before: 0 },
            opening,
          },
        }),
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    const owed = { blockId: block.id, sessionId: session.id, timeZone: "UTC", userId: user.id };
    await settleOwedSessionDay(owed);
    await settleOwedSessionDay(owed);

    const saved = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: block.id } }),
    );

    expect(readBlockPayload(saved).story).toMatchObject({
      beats: [opening],
      completionId: block.id,
    });
  });
});
