import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../../_test-utils/frozen-clock";
import { getBlockElapsedMs } from "../../../sessions/_utils/block-timing";
import { readBlockPayload } from "../../../sessions/block-payload";
import { settleConversation } from "./settle-conversation";

const REVIEW_RUN_ID = "wrun_settlement";

async function settlementFixture() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });

  const [oldItem, currentItem, session, currentSession] = await Promise.all([
    planItemFixture({ kind: "boss", planId: plan.id, position: 1 }),
    planItemFixture({ kind: "boss", planId: plan.id, position: 2 }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    studySessionFixture({ goalId: goal.id, localDate: new Date("2026-01-01"), userId: user.id }),
    db.insert(tables.userProgress).values({ userId: user.id }).returning().then(foundRow),
  ]);

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: { planItemId: oldItem.id },
    sessionId: session.id,
  });

  const { id } = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        goalId: goal.id,
        kind: "checkpoint",
        language: "en",
        level: "A2",
        minutes: 1,
        reviewRunId: REVIEW_RUN_ID,
        scenario: {},
        studyBlockId: block.id,
        targetLanguage: "es",
        titleSnapshot: "A checkpoint call",
        userId: user.id,
      })
      .returning({ id: tables.languageConversations.id }),
  );

  const row = foundRow(
    await db.query.languageConversations.findFirst({
      where: { id },
      with: { chapter: { columns: { id: true, title: true } } },
    }),
  );

  return { block, currentItem, currentSession, oldItem, row, user };
}

describe("conversation settlement during queue changes", () => {
  it("freezes a running call's focused clock while never recording more than it spoke", async () => {
    freezeClock();
    const { block, row, user } = await settlementFixture();
    const now = new Date();

    await db
      .update(tables.studySessionBlocks)
      .set({
        payload: {
          ...readBlockPayload(block),
          timing: { activeAt: new Date(now.getTime() - 20_000).toISOString(), elapsedMs: 0 },
        },
        startedAt: new Date(now.getTime() - 20_000),
        status: "active",
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await settleConversation({
      checkpointKind: "boss",
      feedback: null,
      objectivesMet: [],
      reviewRunId: REVIEW_RUN_ID,
      row,
      speakingEvidence: null,
      spoke: true,
      spokenSeconds: 5,
      testParts: null,
      timeZone: "UTC",
      unitEvidence: true,
      userId: user.id,
    });

    const [event, finished] = await Promise.all([
      db.query.learningEvents.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
    ]);

    expect(event.seconds).toBe(5);
    expect(readBlockPayload(finished).timing).toMatchObject({ activeAt: null, elapsedMs: 20_000 });

    expect(getBlockElapsedMs({ block: finished, now: new Date(now.getTime() + 300_000) })).toBe(
      20_000,
    );
  });

  it("records only focused speech for a paused linked call while keeping its actual spoken time", async () => {
    freezeClock();
    const { block, row, user } = await settlementFixture();
    const now = new Date();
    const focusedMs = 12_999;

    await db
      .update(tables.studySessionBlocks)
      .set({
        payload: { ...readBlockPayload(block), timing: { activeAt: null, elapsedMs: focusedMs } },
        startedAt: new Date(now.getTime() - 45_000),
        status: "active",
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    const other = await studySessionBlockFixture({
      kind: "practice",
      payload: {
        timing: { activeAt: new Date(now.getTime() - 20_000).toISOString(), elapsedMs: 0 },
      },
      sessionId: block.sessionId,
      startedAt: new Date(now.getTime() - 20_000),
      status: "active",
    });

    await expect(
      settleConversation({
        checkpointKind: "boss",
        feedback: null,
        objectivesMet: [],
        reviewRunId: REVIEW_RUN_ID,
        row,
        speakingEvidence: null,
        spoke: true,
        spokenSeconds: 20,
        testParts: null,
        timeZone: "UTC",
        unitEvidence: true,
        userId: user.id,
      }),
    ).resolves.not.toBeNull();

    const [event, daily, savedCall, finished, unchanged] = await Promise.all([
      db.query.learningEvents.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.languageConversations.findFirst({ where: { id: row.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: block.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: other.id } }).then(foundRow),
    ]);

    expect(event.seconds).toBe(12);
    expect(daily.timeSpentSeconds).toBe(12);
    expect(savedCall.spokenSeconds).toBe(20);
    expect(finished.status).toBe("completed");

    expect(readBlockPayload(finished).timing).toMatchObject({
      activeAt: null,
      elapsedMs: focusedMs,
    });

    expect(unchanged).toStrictEqual(other);
  });

  it.each(["replace", "delete"] as const)(
    "reads the linked block after waiting for progress when the queue change is %s",
    async (change) => {
      const { block, currentItem, currentSession, oldItem, row, user } = await settlementFixture();
      const locked = Promise.withResolvers<number>();
      const release = Promise.withResolvers<null>();

      const holder = db.transaction(async (tx) => {
        const [connection] = (
          await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)
        ).rows;

        await tx.execute(sql`
          SELECT id FROM user_progress WHERE user_id = ${user.id}::uuid FOR UPDATE
        `);

        locked.resolve(connection!.pid);
        await release.promise;
      });

      const pid = await locked.promise;

      const settlement = settleConversation({
        checkpointKind: "boss",
        feedback: null,
        objectivesMet: [],
        reviewRunId: REVIEW_RUN_ID,
        row,
        speakingEvidence: null,
        spoke: true,
        spokenSeconds: 20,
        testParts: null,
        timeZone: "UTC",
        unitEvidence: true,
        userId: user.id,
      });

      try {
        await vi.waitFor(
          async () => {
            const waiting = (
              await db.execute<{ pid: number }>(sql`
              SELECT pid FROM pg_stat_activity
              WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
            `)
            ).rows;

            expect(waiting.length).toBeGreaterThan(0);
          },
          { interval: 10, timeout: 4000 },
        );

        if (change === "delete") {
          await db
            .delete(tables.studySessionBlocks)
            .where(eq(tables.studySessionBlocks.id, block.id));
        } else {
          await db
            .update(tables.studySessionBlocks)
            .set({ payload: { planItemId: currentItem.id }, sessionId: currentSession.id })
            .where(eq(tables.studySessionBlocks.id, block.id));
        }
      } finally {
        release.resolve(null);
        await holder;
      }

      await expect(settlement).resolves.not.toBeNull();

      const [event, savedOldItem, savedCurrentItem] = await Promise.all([
        db.query.learningEvents.findFirst({ where: { userId: user.id } }).then(foundRow),
        db.query.planItems.findFirst({ where: { id: oldItem.id } }).then(foundRow),
        db.query.planItems.findFirst({ where: { id: currentItem.id } }).then(foundRow),
      ]);

      expect(savedOldItem.status).toBe("todo");
      expect(savedCurrentItem.status).toBe(change === "delete" ? "todo" : "done");

      expect(event.contentIds).toStrictEqual(
        change === "delete"
          ? { conversationId: row.id, glasses: "heart" }
          : {
              conversationId: row.id,
              ending: { finishedBlock: null, stageWon: null },
              glasses: "heart",
              planItemId: currentItem.id,
              studySessionBlockId: block.id,
              studySessionId: currentSession.id,
            },
      );
    },
  );
});
