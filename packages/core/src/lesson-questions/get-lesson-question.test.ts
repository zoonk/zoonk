import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { createLessonQuestionFixture } from "./_test-utils/create-question";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestion } from "./get-lesson-question";

describe(getLessonQuestion, () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("returns the compact owned question resource", async () => {
    const { question } = await createLessonQuestionFixture();

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toMatchObject({
      question: { context: { kind: "lesson" }, id: question.id, status: "pending" },
      status: "ready",
    });
  });

  it("does not expose another learner's question", async () => {
    const { question } = await createLessonQuestionFixture();
    await signInLearner();

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("gives a Latin reader of Serbian the answer in Latin, and their question as they wrote it", async () => {
    const { lesson, question, user } = await createLessonQuestionFixture();

    await db.transaction(async (tx) => {
      await tx
        .update(tables.lessons)
        .set({ targetLanguage: "sr" })
        .where(eq(tables.lessons.id, lesson.id))
        .returning()
        .then(foundRow);

      await tx
        .update(tables.lessonQuestions)
        .set({ answer: "Кажемо „Здраво“.", question: "Како се каже hello?", status: "completed" })
        .where(eq(tables.lessonQuestions.id, question.id))
        .returning()
        .then(foundRow);

      await tx
        .insert(tables.learnerLanguages)
        .values({ language: "sr", readingScript: "Latn", userId: user.id })
        .returning()
        .then(foundRow);
    });

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toMatchObject({
      question: { answer: "Kažemo „Zdravo“.", question: "Како се каже hello?" },
      status: "ready",
    });
  });

  it("gives a Latin reader a Serbian unit's saved answer in Latin when they open it again", async () => {
    const [user, chapter] = await Promise.all([
      userFixture(),
      libraryChapterFixture({ targetLanguage: "sr" }),
    ]);

    mockSession(user.id);

    const created = await createLessonQuestion({
      input: {
        context: { kind: "chapter" },
        question: "Како се каже hello?",
        requestId: randomUUID(),
      },
      target: { chapterId: chapter.id, kind: "chapter" },
    });

    if (created.status !== "created") {
      throw new Error(`Expected a created question, received ${created.status}`);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(tables.lessonQuestions)
        .set({ answer: "Кажемо „Здраво“.", status: "completed" })
        .where(eq(tables.lessonQuestions.id, created.question.id))
        .returning()
        .then(foundRow);

      await tx
        .insert(tables.learnerLanguages)
        .values({ language: "sr", readingScript: "Latn", userId: user.id })
        .returning()
        .then(foundRow);
    });

    await expect(getLessonQuestion({ questionId: created.question.id })).resolves.toMatchObject({
      question: { answer: "Kažemo „Zdravo“.", question: "Како се каже hello?" },
      status: "ready",
    });
  });
});
