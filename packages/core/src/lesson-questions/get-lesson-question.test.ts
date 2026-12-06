import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { createLessonQuestionFixture } from "./_test-utils/create-question";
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
    const otherUser = await userFixture();

    mockSession(otherUser.id);

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("gives a Latin reader of Serbian the answer in Latin, and their question as they wrote it", async () => {
    const { lesson, question, user } = await createLessonQuestionFixture();

    await prisma.$transaction([
      prisma.lesson.update({ data: { targetLanguage: "sr" }, where: { id: lesson.id } }),
      prisma.lessonQuestion.update({
        data: { answer: "Кажемо „Здраво“.", question: "Како се каже hello?", status: "completed" },
        where: { id: question.id },
      }),
      prisma.learnerLanguage.create({
        data: { language: "sr", readingScript: "Latn", userId: user.id },
      }),
    ]);

    await expect(getLessonQuestion({ questionId: question.id })).resolves.toMatchObject({
      question: { answer: "Kažemo „Zdravo“.", question: "Како се каже hello?" },
      status: "ready",
    });
  });
});
