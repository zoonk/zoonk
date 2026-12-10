import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { memoryInsightFixture } from "@zoonk/testing/fixtures/memory";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { seenInsightQuote } from "../../plans/_test-utils/seen-quote";
import { respondToMemoryInsight } from "./respond-to-memory-insight";

describe("Today card writes", () => {
  it("marks a tip answer once and does not change planning inputs", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const insight = await memoryInsightFixture({ goalId: goal.id, userId: user.id });

    mockSession(user.id);
    const answer = { input: { quote: null, status: "accepted" }, insightId: insight.id } as const;

    await expect(respondToMemoryInsight(answer)).resolves.toMatchObject({ status: "updated" });

    await expect(respondToMemoryInsight(answer)).resolves.toMatchObject({
      status: "alreadyAnswered",
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion,
    });
  });

  it("takes the marker before insight rows and commits one concurrent answer", async () => {
    const user = await userFixture();

    const insight = await memoryInsightFixture({ userId: user.id });

    mockSession(user.id);

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.$queryRaw`SELECT id FROM memory_insights WHERE id = ${insight.id}::uuid FOR UPDATE`,
      userId: user.id,
    });

    const pid = await holder.pid;

    const answer = () =>
      respondToMemoryInsight({
        input: { quote: null, status: "dismissed" },
        insightId: insight.id,
      });

    const writes = Promise.all([answer(), answer()]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, writes]);
    }

    await expect(writes).resolves.toStrictEqual(
      expect.arrayContaining([
        { status: "alreadyAnswered" },
        expect.objectContaining({ status: "updated" }),
      ]),
    );
  });

  it("refuses an acceptance that lost to a dismissal while waiting for its marker", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const insight = await memoryInsightFixture({ goalId: goal.id, userId: user.id });

    mockSession(user.id);

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.memoryInsight.update({ data: { status: "dismissed" }, where: { id: insight.id } }),
      userId: user.id,
    });

    const pid = await holder.pid;

    const answer = respondToMemoryInsight({
      input: { quote: await seenInsightQuote(insight.id), status: "accepted" },
      insightId: insight.id,
    });

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      holder.release();
      await Promise.all([holder.done, answer]);
    }

    await expect(answer).resolves.toStrictEqual({ status: "alreadyAnswered" });

    await expect(
      prisma.memoryInsight.findUniqueOrThrow({ where: { id: insight.id } }),
    ).resolves.toMatchObject({ status: "dismissed" });
  });
});
