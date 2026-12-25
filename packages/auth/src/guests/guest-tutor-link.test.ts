import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { holdTransaction, waitForBlocked } from "./_test-utils/blocked-sessions";
import { createGoal, createLearner, createLesson } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

const OLDER = new Date("2026-09-01T00:00:00Z");
const NEWER = new Date("2026-09-02T00:00:00Z");
const NEWEST = new Date("2026-09-03T00:00:00Z");

function askTutor({
  createdAt,
  libraryStepId,
  question,
  requestId = randomUUID(),
  status = "completed",
  threadId,
}: {
  createdAt: Date;
  libraryStepId?: string;
  question: string;
  requestId?: string;
  status?: "completed" | "failed" | "pending" | "running";
  threadId: string;
}) {
  return db
    .insert(tables.lessonQuestions)
    .values({
      answer: status === "completed" ? `About: ${question}` : null,
      contextKind: "lesson",
      contextSnapshot: {},
      createdAt,
      libraryStepId,
      question,
      requestFingerprint: `fingerprint:${question}`,
      requestId,
      status,
      threadId,
      updatedAt: createdAt,
    })
    .returning()
    .then(foundRow);
}

async function createSameLessonThreads({
  accountUserId,
  guestUserId,
}: {
  accountUserId: string;
  guestUserId: string;
}) {
  const lesson = await createLesson();
  const thread = { kind: "lesson" as const, libraryLessonId: lesson.id };
  const provenance = { model: "test-model", promptVersion: "test", runId: `test-run-${lesson.id}` };

  const [accountThread, guestThread, ...steps] = await Promise.all([
    db
      .insert(tables.lessonQuestionThreads)
      .values({ ...thread, userId: accountUserId })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonQuestionThreads)
      .values({ ...thread, userId: guestUserId })
      .returning()
      .then(foundRow),
    ...[0, 1].map((position) =>
      db
        .insert(tables.steps)
        .values({ ...provenance, content: {}, kind: "explanation", lessonId: lesson.id, position })
        .returning()
        .then(foundRow),
    ),
  ]);

  return { accountThread, guestThread, steps };
}

function readStatuses(questionIds: string[]) {
  return Promise.all(
    questionIds.map((id) =>
      db.query.lessonQuestions
        .findFirst({ columns: { status: true }, where: { id } })
        .then(foundRow),
    ),
  );
}

describe("guest tutor link", () => {
  it("moves a guest's tutor threads to the new account with every question as it was", async () => {
    const [accountId, guestId, lesson] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLesson(),
    ]);

    const goal = await createGoal(guestId);

    const [lessonThread, planThread, secondPlanThread] = await Promise.all([
      db
        .insert(tables.lessonQuestionThreads)
        .values({ kind: "lesson", libraryLessonId: lesson.id, userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", updatedAt: OLDER, userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.lessonQuestionThreads)
        .values({ goalId: goal.id, kind: "plan", updatedAt: NEWER, userId: guestId })
        .returning()
        .then(foundRow),
    ]);

    const questions = await Promise.all([
      askTutor({ createdAt: OLDER, question: "Why green?", threadId: lessonThread.id }),
      askTutor({ createdAt: NEWER, question: "And at night?", threadId: lessonThread.id }),
      askTutor({ createdAt: OLDER, question: "Is my plan too long?", threadId: planThread.id }),
      askTutor({
        createdAt: NEWER,
        question: "How should I review?",
        threadId: secondPlanThread.id,
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(db.query.users.findFirst({ where: { id: guestId } })).resolves.toBeUndefined();

    const threads = await db.query.lessonQuestionThreads.findMany({
      orderBy: { id: "asc" },
      where: { userId: accountId },
    });

    expect(threads.map((thread) => thread.id)).toStrictEqual(
      [lessonThread.id, planThread.id, secondPlanThread.id].toSorted(),
    );

    expect(threads).toContainEqual({ ...planThread, userId: accountId });
    expect(threads).toContainEqual({ ...secondPlanThread, userId: accountId });

    const moved = await db.query.lessonQuestions.findMany({
      where: { id: { in: questions.map((question) => question.id) } },
    });

    expect(moved).toHaveLength(questions.length);

    for (const question of questions) {
      expect(moved).toContainEqual(question);
    }
  });

  it("joins a guest's thread to the account's about the same lesson, keeping both histories", async () => {
    const [accountId, guestId, lesson] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLesson(),
    ]);

    const [accountThread, guestThread] = await Promise.all([
      db
        .insert(tables.lessonQuestionThreads)
        .values({
          createdAt: NEWER,
          kind: "lesson",
          libraryLessonId: lesson.id,
          updatedAt: NEWER,
          userId: accountId,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.lessonQuestionThreads)
        .values({
          createdAt: OLDER,
          kind: "lesson",
          libraryLessonId: lesson.id,
          updatedAt: NEWEST,
          userId: guestId,
        })
        .returning()
        .then(foundRow),
    ]);

    const sharedRequestId = randomUUID();

    const [accountQuestion, guestQuestion, guestRetry] = await Promise.all([
      askTutor({
        createdAt: NEWER,
        question: "Asked on the account",
        requestId: sharedRequestId,
        threadId: accountThread.id,
      }),
      askTutor({ createdAt: OLDER, question: "Asked as a guest", threadId: guestThread.id }),
      askTutor({
        createdAt: NEWEST,
        question: "Asked as a guest with the account's request",
        requestId: sharedRequestId,
        threadId: guestThread.id,
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(db.query.users.findFirst({ where: { id: guestId } })).resolves.toBeUndefined();

    const threads = await db.query.lessonQuestionThreads.findMany({
      where: { libraryLessonId: lesson.id },
      with: { questions: { orderBy: { createdAt: "asc" } } },
    });

    expect(threads).toHaveLength(1);

    const [thread] = threads;

    expect(thread).toMatchObject({
      createdAt: OLDER,
      id: accountThread.id,
      updatedAt: NEWEST,
      userId: accountId,
    });

    expect(thread?.questions.map((question) => question.id)).toStrictEqual([
      guestQuestion.id,
      accountQuestion.id,
      guestRetry.id,
    ]);

    const [movedGuestQuestion, keptAccountQuestion, movedRetry] = thread?.questions ?? [];

    expect(movedGuestQuestion).toStrictEqual({ ...guestQuestion, threadId: accountThread.id });
    expect(keptAccountQuestion).toStrictEqual(accountQuestion);

    expect(movedRetry?.requestId).not.toBe(sharedRequestId);

    expect(movedRetry).toStrictEqual({
      ...guestRetry,
      requestId: movedRetry?.requestId,
      threadId: accountThread.id,
    });
  });

  it("joins a thread the account starts about the same lesson while the guest's moves", async () => {
    const [accountId, guestId, lesson] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLesson(),
    ]);

    const guestThread = foundRow(
      await db
        .insert(tables.lessonQuestionThreads)
        .values({ kind: "lesson", libraryLessonId: lesson.id, userId: guestId })
        .returning(),
    );

    const guestQuestion = await askTutor({
      createdAt: OLDER,
      question: "Asked as a guest",
      threadId: guestThread.id,
    });

    const asking = await holdTransaction(async (transaction) => {
      const thread = foundRow(
        await transaction
          .insert(tables.lessonQuestionThreads)
          .values({ kind: "lesson", libraryLessonId: lesson.id, userId: accountId })
          .returning(),
      );

      await transaction
        .insert(tables.lessonQuestions)
        .values({
          contextKind: "lesson",
          contextSnapshot: {},
          question: "Asked on the account",
          requestFingerprint: "fingerprint:account",
          requestId: randomUUID(),
          threadId: thread.id,
        });

      return thread;
    });

    const linking = linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    try {
      await waitForBlocked({ blocker: asking.blocker, count: 1 });
    } finally {
      asking.release();
    }

    const accountThread = await asking.held;
    await linking;

    const threads = await db.query.lessonQuestionThreads.findMany({
      where: { libraryLessonId: lesson.id },
      with: { questions: { orderBy: { createdAt: "asc" } } },
    });

    expect(threads).toHaveLength(1);
    expect(threads[0]?.id).toBe(accountThread.id);
    expect(threads[0]?.questions).toHaveLength(2);

    expect(threads[0]?.questions[0]).toStrictEqual({
      ...guestQuestion,
      threadId: accountThread.id,
    });
  });

  it("keeps one unanswered turn open per screen in a joined thread so none waits on another", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const learners = { accountUserId: accountId, guestUserId: guestId };

    const [answeringLesson, waitingLesson] = await Promise.all([
      createSameLessonThreads(learners),
      createSameLessonThreads(learners),
    ]);

    const [firstScreen, secondScreen] = answeringLesson.steps;

    const answering = await Promise.all([
      askTutor({
        createdAt: OLDER,
        libraryStepId: firstScreen?.id,
        question: "Guest, failed",
        status: "failed",
        threadId: answeringLesson.guestThread.id,
      }),
      askTutor({
        createdAt: NEWER,
        libraryStepId: firstScreen?.id,
        question: "Account, answering",
        status: "running",
        threadId: answeringLesson.accountThread.id,
      }),
      askTutor({
        createdAt: NEWER,
        libraryStepId: secondScreen?.id,
        question: "Account, another screen",
        status: "pending",
        threadId: answeringLesson.accountThread.id,
      }),
      askTutor({
        createdAt: NEWEST,
        libraryStepId: firstScreen?.id,
        question: "Guest, waiting",
        status: "pending",
        threadId: answeringLesson.guestThread.id,
      }),
    ]);

    const waiting = await Promise.all([
      askTutor({
        createdAt: OLDER,
        question: "Account, failed",
        status: "failed",
        threadId: waitingLesson.accountThread.id,
      }),
      askTutor({
        createdAt: NEWER,
        question: "Guest, waiting",
        status: "pending",
        threadId: waitingLesson.guestThread.id,
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(readStatuses(answering.map((question) => question.id))).resolves.toStrictEqual([
      { status: "completed" },
      { status: "running" },
      { status: "pending" },
      { status: "completed" },
    ]);

    await expect(readStatuses(waiting.map((question) => question.id))).resolves.toStrictEqual([
      { status: "completed" },
      { status: "pending" },
    ]);
  });
});
