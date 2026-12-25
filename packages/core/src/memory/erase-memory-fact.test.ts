import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockAdminSession, mockSession } from "../_test-utils/mock-session";
import { approvalFor, withApproval } from "../_test-utils/staff-approval";
import { getMemoryCacheTag } from "../cache/tags";
import { eraseMemoryFactForSupport } from "./erase-memory-fact";

async function writeExampleLine(userId: string) {
  const lesson = await libraryLessonFixture();
  const step = await libraryStepFixture({ lessonId: lesson.id });

  return db
    .insert(tables.stepExampleLines)
    .values({
      contextKey: "memory-erasure-test",
      model: "test-model",
      promptVersion: "test",
      runId: randomUUID(),
      stepId: step.id,
      text: "An example written from the learner's memory",
      userId,
    })
    .returning()
    .then(foundRow);
}

describe(eraseMemoryFactForSupport, () => {
  it("removes the fact and the facts it replaced for good, leaving the learner's other facts", async () => {
    const [admin, learner] = await Promise.all([userFixture({ role: "admin" }), userFixture()]);

    const [fact, otherFact] = await Promise.all([
      memoryFactFixture({ statement: "Wants Law", userId: learner.id }),
      memoryFactFixture({ statement: "Studies at night", userId: learner.id }),
    ]);

    await memoryFactFixture({
      statement: "Wants Medicine",
      status: "superseded",
      supersededById: fact.id,
      userId: learner.id,
    });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);
    const line = await writeExampleLine(learner.id);

    await expect(
      withApproval(key, (approval) => eraseMemoryFactForSupport({ approval, factId: fact.id })),
    ).resolves.toStrictEqual({ erased: 2, status: "erased" });

    const remaining = await db.query.memoryFacts.findMany({ where: { userId: learner.id } });

    expect(remaining.map((row) => row.id)).toStrictEqual([otherFact.id]);
    expect(revalidateTag).toHaveBeenCalledWith(getMemoryCacheTag(learner.id), { expire: 0 });

    await expect(
      db.query.stepExampleLines.findFirst({ where: { id: line.id } }),
    ).resolves.toBeUndefined();
  });

  it("erases a fact the learner already deleted, with the history deleted with it", async () => {
    const [admin, learner] = await Promise.all([userFixture({ role: "admin" }), userFixture()]);

    const deleted = await memoryFactFixture({
      deletedAt: new Date(),
      status: "deleted",
      userId: learner.id,
    });

    await memoryFactFixture({
      deletedAt: new Date(),
      status: "deleted",
      supersededById: deleted.id,
      userId: learner.id,
    });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    await expect(
      withApproval(key, (approval) => eraseMemoryFactForSupport({ approval, factId: deleted.id })),
    ).resolves.toStrictEqual({ erased: 2, status: "erased" });

    await expect(
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, learner.id)),
    ).resolves.toBe(0);
  });

  it.each([
    { kind: "erase", lineCount: 1, result: { status: "notFound" } },
    { kind: "delete", lineCount: 0, result: { erased: 2, status: "erased" } },
  ])(
    "uses the current history after a concurrent $kind while its learner lock waits",
    async ({ kind, lineCount, result }) => {
      const [admin, learner] = await Promise.all([userFixture({ role: "admin" }), userFixture()]);
      const fact = await memoryFactFixture({ userId: learner.id });

      const history = await memoryFactFixture({
        status: "superseded",
        supersededById: fact.id,
        userId: learner.id,
      });

      const line = await writeExampleLine(learner.id);
      mockAdminSession(admin.id);
      const key = await passkeyFixture(admin.id);

      const eraseApproval = await approvalFor(key, (approval) =>
        eraseMemoryFactForSupport({ approval, factId: fact.id }),
      );

      const writer = holdLearnerLock({
        beforeCommit: (tx) =>
          kind === "erase"
            ? tx
                .delete(tables.memoryFacts)
                .where(matching.memoryFacts({ id: { in: [fact.id, history.id] } }))
            : tx
                .update(tables.memoryFacts)
                .set({ deletedAt: new Date(), status: "deleted" })
                .where(matching.memoryFacts({ id: { in: [fact.id, history.id] } })),
        userId: learner.id,
      });

      const pid = await writer.pid;
      const erase = eraseMemoryFactForSupport({ approval: eraseApproval, factId: fact.id });

      try {
        await waitForBlockedStatement(pid, LEARNER_LOCK);
      } finally {
        writer.release();
        await writer.done;
      }

      await expect(erase).resolves.toStrictEqual(result);

      await expect(
        db.$count(tables.stepExampleLines, eq(tables.stepExampleLines.id, line.id)),
      ).resolves.toBe(lineCount);

      const tags = kind === "erase" ? [] : [[getMemoryCacheTag(learner.id), { expire: 0 }]];

      expect(vi.mocked(revalidateTag).mock.calls).toStrictEqual(tags);

      await expect(
        db.$count(tables.memoryFacts, matching.memoryFacts({ id: { in: [fact.id, history.id] } })),
      ).resolves.toBe(0);
    },
  );

  it("refuses learners and absent sessions, and reports unknown facts", async () => {
    const learner = await userFixture();
    const fact = await memoryFactFixture({ userId: learner.id });

    mockSession(learner.id);

    await expect(eraseMemoryFactForSupport({ factId: fact.id })).resolves.toStrictEqual({
      status: "forbidden",
    });

    mockSession(null);

    await expect(eraseMemoryFactForSupport({ factId: fact.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const admin = await userFixture({ role: "admin" });
    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    const missingId = randomUUID();

    await expect(
      withApproval(key, (approval) => eraseMemoryFactForSupport({ approval, factId: missingId })),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      withApproval(key, (approval) =>
        eraseMemoryFactForSupport({ approval, factId: "not-a-uuid" }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(db.$count(tables.memoryFacts, eq(tables.memoryFacts.id, fact.id))).resolves.toBe(
      1,
    );
  });
});
