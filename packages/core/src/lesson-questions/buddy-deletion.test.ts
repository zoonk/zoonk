import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadEarnedSteps } from "../onboarding-missions/_utils/step-facts";
import { loadDayActivity } from "../sessions/missions/goal-mission-activity";
import { loadBuddyExport } from "../users/_utils/account-export-sections";
import { claimLessonQuestionAnswer } from "./answer-lifecycle";
import { ABANDONED_ANSWER_MS } from "./answer-status";
import { createLessonQuestion } from "./create-lesson-question";
import { deleteBuddyConversation } from "./delete-buddy-conversation";
import { getLessonQuestionThread } from "./get-lesson-question-thread";

function expire(id: string) {
  return db
    .update(tables.lessonQuestions)
    .set({ updatedAt: new Date(Date.now() - ABANDONED_ANSWER_MS - 1) })
    .where(eq(tables.lessonQuestions.id, id))
    .returning()
    .then(foundRow);
}

describe("deleting a Buddy conversation", () => {
  it("lets the learner continue or delete when a send never reached the answer step", async () => {
    const { id: userId } = await userFixture();
    const goal = await goalFixture({ userId });
    await planFixture({ goalId: goal.id, graph: { skills: [] } });
    mockSession(userId);
    const target = { conversationId: randomUUID(), goalId: goal.id, kind: "plan" } as const;

    const ask = () =>
      createLessonQuestion({
        input: { context: { kind: "plan" }, question: "How?", requestId: randomUUID() },
        target,
      });

    const first = await ask();

    if (first.status !== "created") {
      throw new Error(first.status);
    }

    await expect(ask()).resolves.toMatchObject({ status: "conflict" });
    await expect(deleteBuddyConversation(target)).resolves.toMatchObject({ status: "conflict" });

    await expire(first.question.id);

    await expect(getLessonQuestionThread({ target })).resolves.toMatchObject({
      thread: { questions: [{ status: "failed" }] },
    });

    const next = await ask();

    if (next.status !== "created") {
      throw new Error(next.status);
    }

    await expect(
      claimLessonQuestionAnswer({ questionId: first.question.id }),
    ).resolves.toMatchObject({ status: "conflict" });

    await expect(
      claimLessonQuestionAnswer({ questionId: next.question.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(deleteBuddyConversation(target)).resolves.toMatchObject({ status: "conflict" });

    await expire(next.question.id);

    await expect(deleteBuddyConversation(target)).resolves.toMatchObject({ status: "deleted" });
  });

  it("keeps first-step and daily credit after removing the only chat", async () => {
    const { id: userId } = await userFixture();
    const goal = await goalFixture({ timezone: "UTC", userId });
    const plan = await planFixture({ goalId: goal.id, graph: { skills: [] } });
    mockSession(userId);
    const conversationId = randomUUID();
    const target = { conversationId, goalId: goal.id, kind: "plan" } as const;

    const input = {
      context: { kind: "plan" },
      question: "What comes next?",
      requestId: randomUUID(),
    } as const;

    const result = await createLessonQuestion({ input, target });

    if (result.status !== "created") {
      throw new Error(result.status);
    }

    const askedAt = new Date(result.question.createdAt);

    const day = () =>
      loadDayActivity({
        goal,
        localDate: getDateInTimeZone({ date: askedAt, timeZone: "UTC" }),
        picks: [{ anchor: {}, kind: "askBuddy", total: 1 }],
      });

    await expect(day()).resolves.toMatchObject({ questions: 1 });

    await expect(loadEarnedSteps(db, userId)).resolves.toContain("askBuddy");

    const id = result.question.id;

    const [feedback, memory, applied] = await Promise.all([
      db
        .insert(tables.feedback)
        .values({
          context: { contentId: id, contentKind: "lessonQuestion" },
          message: "Helpful",
          userId,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.memoryFacts)
        .values({
          category: "preferences",
          origin: "said",
          sourceRef: { id, kind: "chat" },
          statement: "Likes examples",
          userId,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.planChanges)
        .values({ kind: "edited", planId: plan.id, reason: "Study rhythm", status: "applied" })
        .returning()
        .then(foundRow),
    ]);

    const usage = { kind: "tutorMessage", targetId: id, userId } satisfies Filter<"usageRecords">;

    await expect(db.$count(tables.usageRecords, matching.usageRecords(usage))).resolves.toBe(1);

    await db
      .update(tables.lessonQuestions)
      .set({
        answer: "Practice",
        planChangeId: applied.id,
        status: "completed",
        toolOffer: { kind: "goal" },
      })
      .where(eq(tables.lessonQuestions.id, id));

    const deleted = await Promise.all([
      deleteBuddyConversation(target),
      deleteBuddyConversation(target),
    ]);

    expect(deleted).toStrictEqual([{ status: "deleted" }, { status: "deleted" }]);
    await expect(db.query.lessonQuestions.findFirst({ where: { id } })).resolves.toBeUndefined();
    await expect(loadBuddyExport(userId)).resolves.toMatchObject({ conversations: [] });
    await expect(db.$count(tables.usageRecords, matching.usageRecords(usage))).resolves.toBe(1);

    await expect(
      db.query.feedback.findFirst({ where: { id: feedback.id } }),
    ).resolves.toStrictEqual(feedback);

    await expect(
      db.query.memoryFacts.findFirst({ where: { id: memory.id } }),
    ).resolves.toStrictEqual(memory);

    await expect(
      db.query.planChanges.findFirst({ where: { id: applied.id } }),
    ).resolves.toStrictEqual(applied);

    await expect(day()).resolves.toMatchObject({ questions: 1 });

    await expect(loadEarnedSteps(db, userId)).resolves.toContain("askBuddy");

    await expect(createLessonQuestion({ input, target })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("refuses another goal, a lesson thread and a live answer, but allows a cut-off answer", async () => {
    const { id: userId } = await userFixture();
    const [goal, other] = await Promise.all([goalFixture({ userId }), goalFixture({ userId })]);
    mockSession(userId);

    const thread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", userId })
        .returning(),
    );

    const question = foundRow(
      await db
        .insert(tables.lessonQuestions)
        .values({
          contextKind: "plan",
          contextSnapshot: {},
          goalId: goal.id,
          question: "How?",
          requestFingerprint: "example",
          requestId: randomUUID(),
          status: "running",
          threadId: thread.id,
        })
        .returning(),
    );

    const target = { conversationId: thread.id, goalId: goal.id };

    await expect(deleteBuddyConversation({ ...target, goalId: other.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    const lesson = foundRow(
      await db.insert(tables.lessonQuestionThreads).values({ kind: "lesson", userId }).returning(),
    );

    await expect(
      deleteBuddyConversation({ ...target, conversationId: lesson.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(deleteBuddyConversation(target)).resolves.toStrictEqual({ status: "conflict" });

    await expire(question.id);

    await expect(deleteBuddyConversation(target)).resolves.toStrictEqual({ status: "deleted" });
  });
});
