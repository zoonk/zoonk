import { randomUUID } from "node:crypto";
import { type Filter, asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getDailySpendBudgetMicros } from "../entitlements/limits";
import { createLessonQuestionFixture } from "./_test-utils/create-question";
import {
  parseLessonQuestionContextSnapshot,
  toDatabaseLessonQuestionContextSnapshot,
} from "./_utils/context-snapshot-schema";
import {
  claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  failLessonQuestionAnswer,
} from "./answer-lifecycle";
import { ABANDONED_ANSWER_MS } from "./answer-status";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestionThread } from "./get-lesson-question-thread";

const ANSWER_RUN = {
  generatedAt: "2026-09-27T12:00:00.000Z",
  promptVersion: "lesson-question-test",
  runId: "run-lesson-question-test",
};

async function createFollowUpQuestion({
  lessonId,
  question,
}: {
  lessonId: string;
  question: string;
}) {
  const created = await createLessonQuestion({
    input: { context: { kind: "lesson" }, question, requestId: randomUUID() },
    target: { kind: "lesson", lessonId },
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created follow-up, received ${created.status}`);
  }

  return created.question;
}

describe("lesson question answer lifecycle", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("isolates generation and follow-up history by step", async () => {
    const { lesson, question, steps } = await createLessonQuestionFixture({
      steps: ["explanation", "workedExample"],
    });

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "Lesson summary", status: "completed" })
      .where(eq(tables.lessonQuestions.id, question.id));

    const created = await Promise.all(
      steps.map((step) =>
        createLessonQuestion({
          input: {
            context: { kind: "step", stepId: step.id, stepNumber: step.position + 1 },
            question: `Explain step ${step.position}`,
            requestId: randomUUID(),
          },
          target: { kind: "lesson", lessonId: lesson.id },
        }),
      ),
    );

    const [first, second] = created;

    if (first?.status !== "created" || second?.status !== "created") {
      throw new Error("Expected both step questions");
    }

    const claims = await Promise.all(
      [first, second].map((result) =>
        claimLessonQuestionAnswer({ questionId: result.question.id }),
      ),
    );

    expect(claims).toMatchObject([
      { claim: { priorTurns: [] }, status: "ready" },
      { claim: { priorTurns: [] }, status: "ready" },
    ]);

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "First step explanation", status: "completed" })
      .where(eq(tables.lessonQuestions.id, first.question.id));

    const firstStep = steps[0];

    if (!firstStep) {
      throw new Error("Expected the first step");
    }

    const followUp = await createLessonQuestion({
      input: {
        context: { kind: "step", stepId: firstStep.id, stepNumber: 1 },
        question: "Can you give an example?",
        requestId: randomUUID(),
      },
      target: { kind: "lesson", lessonId: lesson.id },
    });

    if (followUp.status !== "created") {
      throw new Error("Expected a follow-up");
    }

    await expect(
      claimLessonQuestionAnswer({ questionId: followUp.question.id }),
    ).resolves.toMatchObject({
      claim: {
        priorTurns: [{ answer: "First step explanation", question: first.question.question }],
      },
      status: "ready",
    });
  });

  it("atomically claims generation and blocks duplicate claims", async () => {
    const { question } = await createLessonQuestionFixture();

    const [first, duplicate] = await Promise.all([
      claimLessonQuestionAnswer({ questionId: question.id }),
      claimLessonQuestionAnswer({ questionId: question.id }),
    ]);

    expect([first.status, duplicate.status].toSorted()).toStrictEqual(["conflict", "ready"]);

    const ready = first.status === "ready" ? first : duplicate;

    if (ready.status !== "ready") {
      throw new Error("Expected one answer claim");
    }

    expect(ready.claim).toMatchObject({
      priorTurns: [],
      question: "How does this connect?",
      questionId: question.id,
      revision: 1,
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: question.id } }).then(foundRow),
    ).resolves.toMatchObject({
      generationRevision: 1,
      requestedModel: "openai/gpt-6-luna",
      status: "running",
    });
  });

  it("allows only the earliest unfinished turn to claim generation", async () => {
    const { lesson, question } = await createLessonQuestionFixture();

    await db
      .update(tables.lessonQuestions)
      .set({ answer: "Temporary completed answer", status: "completed" })
      .where(eq(tables.lessonQuestions.id, question.id));

    const followUp = await createFollowUpQuestion({
      lessonId: lesson.id,
      question: "Can we go deeper?",
    });

    await db
      .update(tables.lessonQuestions)
      .set({
        answer: null,
        status: "pending",
        updatedAt: new Date(Date.now() - ABANDONED_ANSWER_MS - 1),
      })
      .where(eq(tables.lessonQuestions.id, question.id));

    const [first, second] = await Promise.all([
      claimLessonQuestionAnswer({ questionId: question.id }),
      claimLessonQuestionAnswer({ questionId: followUp.id }),
    ]);

    expect(first.status).toBe("ready");
    expect(second).toStrictEqual({ status: "conflict" });

    await expect(
      db.query.lessonQuestions.findMany({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { id: { in: [question.id, followUp.id] } },
      }),
    ).resolves.toMatchObject([{ status: "running" }, { status: "pending" }]);
  });

  it("does not answer retained history after its lesson is removed", async () => {
    const { lesson, question } = await createLessonQuestionFixture();

    await db.delete(tables.lessons).where(eq(tables.lessons.id, lesson.id));

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: question.id } }).then(foundRow),
    ).resolves.toMatchObject({ generationRevision: 0, status: "pending" });
  });

  it.each(["failed", "abandoned"])("safely retries a %s answer", async (cause) => {
    const { lesson, question, user } = await createLessonQuestionFixture();

    const firstClaim = await claimLessonQuestionAnswer({ questionId: question.id });

    if (firstClaim.status !== "ready") {
      throw new Error(`Expected a ready claim, received ${firstClaim.status}`);
    }

    if (cause === "abandoned") {
      await db
        .update(tables.lessonQuestions)
        .set({ updatedAt: new Date(Date.now() - 180_000) })
        .where(eq(tables.lessonQuestions.id, question.id));
    } else {
      await failLessonQuestionAnswer({
        answerShown: true,
        questionId: question.id,
        revision: firstClaim.claim.revision,
      });
    }

    const retry = await claimLessonQuestionAnswer({ questionId: question.id });

    if (retry.status !== "ready") {
      throw new Error(`Expected a ready retry, received ${retry.status}`);
    }

    expect(retry.claim.revision).toBe(2);

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "tutorMessage", targetId: question.id, userId: user.id }),
      ),
    ).resolves.toBe(1);

    await expect(
      completeLessonQuestionAnswer({
        ...ANSWER_RUN,
        answer: "Stale answer",
        finishReason: "stop",
        model: "openai/gpt-6-luna",
        provider: "openai",
        questionId: question.id,
        revision: firstClaim.claim.revision,
      }),
    ).resolves.toStrictEqual({ status: "stale" });

    await expect(
      completeLessonQuestionAnswer({
        ...ANSWER_RUN,
        answer: "Current answer",
        finishReason: "stop",
        model: "google/gemini-3.1-flash-lite",
        provider: "google",
        questionId: question.id,
        revision: retry.claim.revision,
      }),
    ).resolves.toStrictEqual({ status: "updated" });

    const stored = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: question.id } }),
    );

    expect(stored).toMatchObject({
      answer: "Current answer",
      finishReason: "stop",
      generatedAt: new Date(ANSWER_RUN.generatedAt),
      generationRevision: 2,
      model: "google/gemini-3.1-flash-lite",
      promptVersion: ANSWER_RUN.promptVersion,
      provider: "google",
      runId: ANSWER_RUN.runId,
      status: "completed",
    });

    const thread = await getLessonQuestionThread({
      target: { kind: "lesson", lessonId: lesson.id },
    });

    expect(thread).toMatchObject({
      status: "ready",
      thread: {
        questions: [expect.objectContaining({ answer: "Current answer", status: "completed" })],
      },
    });
  });

  it("gives the tutor message back once for an answer that failed before any words", async () => {
    const { question, user } = await createLessonQuestionFixture();
    const claim = await claimLessonQuestionAnswer({ questionId: question.id });

    if (claim.status !== "ready") {
      throw new Error(`Expected a ready claim, received ${claim.status}`);
    }

    const charged = {
      kind: "tutorMessage",
      targetId: question.id,
      userId: user.id,
    } satisfies Filter<"usageRecords">;

    const failure = { answerShown: false, questionId: question.id, revision: claim.claim.revision };

    await expect(failLessonQuestionAnswer(failure)).resolves.toStrictEqual({ status: "updated" });
    await expect(failLessonQuestionAnswer(failure)).resolves.toStrictEqual({ status: "stale" });
    await expect(db.$count(tables.usageRecords, matching.usageRecords(charged))).resolves.toBe(0);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(db.$count(tables.usageRecords, matching.usageRecords(charged))).resolves.toBe(1);
  });

  it.each(["failed", "abandoned"])(
    "allows moving past a %s answer and retrying it after the next turn",
    async (cause) => {
      const { lesson, question } = await createLessonQuestionFixture();
      const original = { questionId: question.id };
      await claimLessonQuestionAnswer(original);

      if (cause === "failed") {
        await failLessonQuestionAnswer({ ...original, answerShown: false, revision: 1 });
      } else {
        await db
          .update(tables.lessonQuestions)
          .set({ updatedAt: new Date(Date.now() - 180_000) })
          .where(eq(tables.lessonQuestions.id, question.id));
      }

      const next = await createFollowUpQuestion({
        lessonId: lesson.id,
        question: "What is an orbit?",
      });

      await expect(claimLessonQuestionAnswer(original)).resolves.toMatchObject({
        status: "conflict",
      });

      await expect(claimLessonQuestionAnswer({ questionId: next.id })).resolves.toMatchObject({
        claim: { priorTurns: [] },
        status: "ready",
      });

      await expect(claimLessonQuestionAnswer(original)).resolves.toMatchObject({
        status: "conflict",
      });

      await completeLessonQuestionAnswer({
        ...ANSWER_RUN,
        answer: "A path.",
        finishReason: "stop",
        model: "openai/gpt-6-luna",
        provider: "openai",
        questionId: next.id,
        revision: 1,
      });

      await expect(claimLessonQuestionAnswer(original)).resolves.toMatchObject({
        claim: { priorTurns: [], revision: 2 },
        status: "ready",
      });
    },
  );

  it("keeps the tutor message of a failed answer the learner saw part of", async () => {
    const { question, user } = await createLessonQuestionFixture();
    const claim = await claimLessonQuestionAnswer({ questionId: question.id });

    if (claim.status !== "ready") {
      throw new Error(`Expected a ready claim, received ${claim.status}`);
    }

    await failLessonQuestionAnswer({
      answerShown: true,
      questionId: question.id,
      revision: claim.claim.revision,
    });

    await claimLessonQuestionAnswer({ questionId: question.id });
    await failLessonQuestionAnswer({ answerShown: false, questionId: question.id, revision: 2 });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "tutorMessage", targetId: question.id, userId: user.id }),
      ),
    ).resolves.toBe(1);
  });

  it.each([
    [1, 0],
    [2, 1],
  ])("settles a pre-deploy message after empty attempt %i", async (revision, remaining) => {
    const { question, user } = await createLessonQuestionFixture();

    const where = {
      kind: "tutorMessage",
      targetId: question.id,
      userId: user.id,
    } satisfies Filter<"usageRecords">;

    await db
      .update(tables.usageRecords)
      .set({ tutorRevision: null })
      .where(matching.usageRecords(where));

    await db
      .update(tables.lessonQuestions)
      .set({ generationRevision: revision, status: "running" })
      .where(eq(tables.lessonQuestions.id, question.id));

    await failLessonQuestionAnswer({ answerShown: false, questionId: question.id, revision });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ ...where, releasedAt: { isNull: true } }),
      ),
    ).resolves.toBe(remaining);
  });

  it("admits another attempt on a paid question only while the daily spend budget allows it", async () => {
    const { question, user } = await createLessonQuestionFixture();
    const questionId = question.id;
    await claimLessonQuestionAnswer({ questionId });
    await failLessonQuestionAnswer({ answerShown: true, questionId, revision: 1 });

    await db
      .update(tables.usageRecords)
      .set({ costMicros: getDailySpendBudgetMicros("free") })
      .where(matching.usageRecords({ targetId: questionId, userId: user.id }));

    await expect(claimLessonQuestionAnswer({ questionId })).resolves.toMatchObject({
      decision: { limit: { resource: "aiSpend" }, status: "limitReached" },
      status: "usageRefused",
    });

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({
          kind: "tutorMessage",
          releasedAt: { isNull: true },
          userId: user.id,
        }),
      ),
    ).resolves.toBe(1);
  });

  it("reads an answer cut off with the function serving it as failed", async () => {
    const { lesson, question } = await createLessonQuestionFixture();
    await claimLessonQuestionAnswer({ questionId: question.id });
    const target = { kind: "lesson" as const, lessonId: lesson.id };

    await expect(getLessonQuestionThread({ target })).resolves.toMatchObject({
      thread: { questions: [expect.objectContaining({ status: "running" })] },
    });

    await db
      .update(tables.lessonQuestions)
      .set({ updatedAt: new Date(Date.now() - 180_000) })
      .where(eq(tables.lessonQuestions.id, question.id));

    await expect(getLessonQuestionThread({ target })).resolves.toMatchObject({
      thread: { questions: [expect.objectContaining({ status: "failed" })] },
    });
  });

  it("limits generation history to the latest twelve completed turns", async () => {
    const { lesson, question } = await createLessonQuestionFixture();

    const storedQuestion = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: question.id } }),
    );

    const contextSnapshot = toDatabaseLessonQuestionContextSnapshot(
      parseLessonQuestionContextSnapshot(storedQuestion.contextSnapshot),
    );

    const firstCreatedAt = new Date("2026-01-01T00:00:00.000Z");

    await db.transaction(async (tx) => {
      await tx
        .update(tables.lessonQuestions)
        .set({
          answer: "Answer 1",
          createdAt: firstCreatedAt,
          status: "completed",
          updatedAt: firstCreatedAt,
        })
        .where(eq(tables.lessonQuestions.id, question.id))
        .returning()
        .then(foundRow);

      await tx.insert(tables.lessonQuestions).values(
        Array.from({ length: 14 }, (_, index) => {
          const questionNumber = index + 2;
          const createdAt = new Date(firstCreatedAt.getTime() + questionNumber * 1000);

          return {
            answer: `Answer ${questionNumber}`,
            contextKind: "lesson" as const,
            contextSnapshot,
            createdAt,
            question: `Question ${questionNumber}`,
            requestFingerprint: `prior-turn-${questionNumber}`,
            requestId: randomUUID(),
            status: "completed" as const,
            threadId: storedQuestion.threadId,
            updatedAt: createdAt,
          };
        }),
      );
    });

    const followUp = await createFollowUpQuestion({ lessonId: lesson.id, question: "Question 16" });

    const claim = await claimLessonQuestionAnswer({ questionId: followUp.id });

    if (claim.status !== "ready") {
      throw new Error(`Expected a ready claim, received ${claim.status}`);
    }

    expect(claim.claim.priorTurns).toStrictEqual(
      Array.from({ length: 12 }, (_, index) => {
        const questionNumber = index + 4;
        return { answer: `Answer ${questionNumber}`, question: `Question ${questionNumber}` };
      }),
    );
  });

  it("never lets another learner claim or finish the question", async () => {
    const { question } = await createLessonQuestionFixture();
    const otherUser = await userFixture();
    mockSession(otherUser.id);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      completeLessonQuestionAnswer({
        ...ANSWER_RUN,
        answer: "Not yours",
        finishReason: "stop",
        model: "openai/gpt-6-luna",
        provider: "openai",
        questionId: question.id,
        revision: 1,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
