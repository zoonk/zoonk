import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { LEARNER_LOCK, holdLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { persistLearnerAnswer } from "../learner/record-learner-answer";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload, toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";

async function setup(kind: "checkpoint" | "practice" = "checkpoint") {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

  const session = await studySessionFixture({ userId: user.id });

  const block = await studySessionBlockFixture({
    kind,
    payload: toBlockPayload({
      checkpoint:
        kind === "checkpoint"
          ? { kind: "boss", mock: false, passMark: 1, rematch: false, timeLimitMinutes: null }
          : null,
      itemIds: [item.id],
    }),
    sessionId: session.id,
    startedAt: new Date(),
    status: "active",
  });

  mockSession(user.id);

  const submit = (right: boolean) =>
    answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item, right }),
        durationMs: 1000,
        itemId: item.id,
      },
      sessionId: session.id,
    });

  return { block, item, session, skill, submit, user };
}

describe("checkpoint answer recording", () => {
  it("rolls back the checkpoint attempt, memory, and notebook together when recording aborts", async () => {
    const { item, session, skill, user } = await setup();

    await expect(
      db.transaction(async (transaction) => {
        await persistLearnerAnswer({
          input: {
            answer: { selectedIndex: 1 },
            graded: { durationMs: 1000, isCorrect: false },
            itemId: item.id,
            language: "en",
            mistake: {
              questionText: "Which rule applies?",
              snapshot: { answer: "Wrong answer", question: "Which rule applies?" },
            },
            purpose: "learning",
            skillId: skill.id,
            studySessionId: session.id,
            timeZone: "UTC",
            userId: user.id,
          },
          transaction,
        });

        throw new Error("Abort checkpoint recording");
      }),
    ).rejects.toThrow("Abort checkpoint recording");

    const counts = await Promise.all([
      db.$count(tables.attempts, eq(tables.attempts.userId, user.id)),
      db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, user.id)),
      db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id)),
    ]);

    expect(counts).toStrictEqual([0, 0, 0]);
  });

  it("does not acknowledge a replay until the first answer's memory review commits", async () => {
    const { block, session, skill, submit, user } = await setup();

    const memory = await learnerSkillFixture({
      difficulty: 5,
      lastReviewedAt: new Date(Date.now() - 86_400_000),
      recallDays: 2,
      reps: 2,
      skillId: skill.id,
      stability: 8,
      state: "solid",
      userId: user.id,
    });

    const holder = holdLock({
      lock: (tx) =>
        tx.execute(sql`SELECT id FROM learner_skills WHERE id = ${memory.id}::uuid FOR UPDATE`),
    });

    const holderPid = await holder.pid;
    const first = Promise.allSettled([submit(true)]);
    const replay = Promise.withResolvers<Awaited<ReturnType<typeof submit>>>();

    try {
      await waitForBlockedStatement(holderPid, /learner_skills/u);
      void submit(false).then(replay.resolve, replay.reject);
      await waitForBlockedStatement(holderPid, LEARNER_LOCK);

      await expect(
        db.$count(
          tables.attempts,
          matching.attempts({ studySessionId: session.id, userId: user.id }),
        ),
      ).resolves.toBe(0);
    } finally {
      holder.release();
      await holder.done;
      await first;
    }

    await expect(first).resolves.toMatchObject([
      { status: "fulfilled", value: { status: "ready" } },
    ]);

    await expect(replay.promise).resolves.toMatchObject({
      feedback: { isCorrect: true },
      status: "ready",
    });

    await expect(
      db.$count(
        tables.attempts,
        matching.attempts({ studySessionId: session.id, userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(
      db.query.learnerSkills.findFirst({ where: { id: memory.id } }).then(foundRow),
    ).resolves.toMatchObject({ recallDays: 3, reps: 3, state: "mastered" });

    await expect(
      finishStudyBlock({ blockId: block.id, input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({
      completion: { checkpoint: { answers: [{ isCorrect: true }], correct: 1, total: 1 } },
      status: "ready",
    });
  });

  it("classifies a checkpoint mistake from the answers before the committed attempt", async () => {
    const { item, skill, submit, user } = await setup();

    await learnerSkillFixture({ reps: 5, skillId: skill.id, state: "learning", userId: user.id });

    await Promise.all(
      [true, true, true, true, false].map((isCorrect, index) =>
        attemptFixture({
          answeredAt: new Date(Date.now() - (index + 1) * 60_000),
          isCorrect,
          itemId: item.id,
          skillId: skill.id,
          userId: user.id,
        }),
      ),
    );

    await expect(submit(false)).resolves.toMatchObject({
      feedback: { isCorrect: false },
      status: "ready",
    });

    const mistake = foundRow(
      await db.query.mistakes.findFirst({ where: { itemId: item.id, userId: user.id } }),
    );

    expect(mistake.cause).toBe("trap");

    await expect(
      db.query.attempts.findFirst({ where: { id: mistake.attemptId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({ cause: "trap", evidence: "independent" });
  });

  it.each(["checkpoint", "practice"] as const)(
    "records parallel submissions once: %s",
    async (kind) => {
      const { item, session, skill, submit, user } = await setup(kind);

      const holder = holdLock({
        lock: (tx) => tx.execute(sql`SELECT id FROM items WHERE id = ${item.id}::uuid FOR UPDATE`),
      });

      const holderPid = await holder.pid;
      const submissions = Promise.allSettled([submit(true), submit(false)]);

      try {
        await waitForBlockedStatement(holderPid, /attempts/u);
        await waitForBlockedStatement(holderPid, LEARNER_LOCK);
      } finally {
        holder.release();
        await holder.done;
        await submissions;
      }

      const attempts = await db.query.attempts.findMany({
        where: { itemId: item.id, studySessionId: session.id, userId: user.id },
      });

      expect(attempts).toMatchObject([{ evidence: "independent" }]);

      const answered = { feedback: { isCorrect: attempts[0]?.isCorrect }, status: "ready" };

      const settled = await submissions;

      const outcomes = settled
        .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
        .toSorted((first, second) => first.status.localeCompare(second.status));

      expect(outcomes).toMatchObject(
        kind === "checkpoint" ? [answered, answered] : [{ status: "alreadyAnswered" }, answered],
      );

      const memory = foundRow(
        await db.query.learnerSkills.findFirst({ where: { skillId: skill.id, userId: user.id } }),
      );

      expect(memory.reps).toBe(1);
    },
  );

  it("returns an existing checkpoint answer on a later retry, without another memory review", async () => {
    const { block, session, submit, user } = await setup();

    await expect(submit(false)).resolves.toMatchObject({
      feedback: { isCorrect: false },
      status: "ready",
    });

    await db
      .update(tables.studySessionBlocks)
      .set({ completedAt: new Date(), finishedOn: session.localDate, status: "completed" })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(submit(true)).resolves.toMatchObject({
      feedback: { isCorrect: false },
      status: "ready",
    });

    await expect(
      db.$count(
        tables.attempts,
        matching.attempts({ studySessionId: session.id, userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(db.$count(tables.mistakes, eq(tables.mistakes.userId, user.id))).resolves.toBe(1);
  });

  it.each(["completed", "deleted", "replaced"] as const)(
    "rechecks a checkpoint that was %s while the answer waited for its block lock",
    async (change) => {
      const { block, session, submit, user } = await setup();

      const holder = holdLock({
        beforeCommit: (tx) =>
          change === "deleted"
            ? tx.delete(tables.studySessionBlocks).where(eq(tables.studySessionBlocks.id, block.id))
            : tx
                .update(tables.studySessionBlocks)
                .set(
                  change === "completed"
                    ? {
                        completedAt: new Date(),
                        finishedOn: session.localDate,
                        status: "completed",
                      }
                    : { payload: toBlockPayload({ itemIds: [] }) },
                )
                .where(eq(tables.studySessionBlocks.id, block.id)),
        lock: (tx) =>
          tx.execute(
            sql`SELECT id FROM study_session_blocks WHERE id = ${block.id}::uuid FOR UPDATE`,
          ),
      });

      const holderPid = await holder.pid;
      const answering = Promise.allSettled([submit(true)]);

      try {
        await waitForBlockedStatement(holderPid, /study_session_blocks/u);
      } finally {
        holder.release();
        await holder.done;
        await answering;
      }

      const status = { completed: "blockNotActive", deleted: "notFound", replaced: "invalidItem" }[
        change
      ];

      await expect(answering).resolves.toMatchObject([{ status: "fulfilled", value: { status } }]);

      await expect(
        db.$count(
          tables.attempts,
          matching.attempts({ studySessionId: session.id, userId: user.id }),
        ),
      ).resolves.toBe(0);

      await expect(
        db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, user.id)),
      ).resolves.toBe(0);
    },
  );

  it("still records the same practice item again in a later session", async () => {
    const { block, item, submit, user } = await setup("practice");

    await expect(submit(false)).resolves.toMatchObject({ status: "ready" });

    const retrySession = await studySessionFixture({
      localDate: new Date("2030-01-02"),
      userId: user.id,
    });

    const retryBlock = await studySessionBlockFixture({
      kind: "practice",
      payload: readBlockPayload(block),
      sessionId: retrySession.id,
      startedAt: new Date(),
      status: "active",
    });

    await expect(
      answerStudyQuestion({
        blockId: retryBlock.id,
        input: {
          answer: pickInBlock({ blockId: retryBlock.id, item }),
          durationMs: 1000,
          itemId: item.id,
        },
        sessionId: retrySession.id,
      }),
    ).resolves.toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

    const attempts = await db.query.attempts.findMany({
      orderBy: { answeredAt: "asc" },
      where: { itemId: item.id, userId: user.id },
    });

    expect(attempts.map((attempt) => attempt.isCorrect)).toStrictEqual([false, true]);
  });
});
