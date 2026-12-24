import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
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
  return found(
    prisma.orm.public.LessonQuestion.where({ id }).updateAll({
      updatedAt: new Date(Date.now() - ABANDONED_ANSWER_MS - 1),
    }),
  );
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

    await expect(loadEarnedSteps(prisma, userId)).resolves.toContain("askBuddy");

    const id = result.question.id;

    const [feedback, memory, applied] = await Promise.all([
      prisma.orm.public.Feedback.create({
        context: { contentId: id, contentKind: "lessonQuestion" },
        message: "Helpful",
        userId,
      }),
      prisma.orm.public.MemoryFact.create({
        category: "preferences",
        origin: "said",
        sourceRef: { id, kind: "chat" },
        statement: "Likes examples",
        userId,
      }),
      prisma.orm.public.PlanChange.create({
        kind: "edited",
        planId: plan.id,
        reason: "Study rhythm",
        status: "applied",
      }),
    ]);

    const usage = { kind: "tutorMessage", targetId: id, userId } as const;

    await expect(countRows(prisma.orm.public.UsageRecord.where(usage))).resolves.toBe(1);

    await found(
      prisma.orm.public.LessonQuestion.where({ id }).updateAll({
        answer: "Practice",
        planChangeId: applied.id,
        status: "completed",
        toolOffer: { kind: "goal" },
      }),
    );

    const deleted = await Promise.all([
      deleteBuddyConversation(target),
      deleteBuddyConversation(target),
    ]);

    expect(deleted).toStrictEqual([{ status: "deleted" }, { status: "deleted" }]);
    await expect(prisma.orm.public.LessonQuestion.where({ id }).first()).resolves.toBeNull();
    await expect(loadBuddyExport(userId)).resolves.toMatchObject({ conversations: [] });
    await expect(countRows(prisma.orm.public.UsageRecord.where(usage))).resolves.toBe(1);

    await expect(
      prisma.orm.public.Feedback.where({ id: feedback.id }).first(),
    ).resolves.toStrictEqual(feedback);

    await expect(
      prisma.orm.public.MemoryFact.where({ id: memory.id }).first(),
    ).resolves.toStrictEqual(memory);

    await expect(
      prisma.orm.public.PlanChange.where({ id: applied.id }).first(),
    ).resolves.toStrictEqual(applied);

    await expect(day()).resolves.toMatchObject({ questions: 1 });

    await expect(loadEarnedSteps(prisma, userId)).resolves.toContain("askBuddy");

    await expect(createLessonQuestion({ input, target })).resolves.toMatchObject({
      status: "notFound",
    });
  });

  it("refuses another goal, a lesson thread and a live answer, but allows a cut-off answer", async () => {
    const { id: userId } = await userFixture();
    const [goal, other] = await Promise.all([goalFixture({ userId }), goalFixture({ userId })]);
    mockSession(userId);

    const thread = await prisma.orm.public.LessonQuestionThread.create({
      goalId: goal.id,
      kind: "plan",
      userId,
    });

    const question = await prisma.orm.public.LessonQuestion.create({
      contextKind: "plan",
      contextSnapshot: {},
      goalId: goal.id,
      question: "How?",
      requestFingerprint: "example",
      requestId: randomUUID(),
      status: "running",
      threadId: thread.id,
    });

    const target = { conversationId: thread.id, goalId: goal.id };

    await expect(deleteBuddyConversation({ ...target, goalId: other.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    const lesson = await prisma.orm.public.LessonQuestionThread.create({ kind: "lesson", userId });

    await expect(
      deleteBuddyConversation({ ...target, conversationId: lesson.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(deleteBuddyConversation(target)).resolves.toStrictEqual({ status: "conflict" });

    await expire(question.id);

    await expect(deleteBuddyConversation(target)).resolves.toStrictEqual({ status: "deleted" });
  });
});
