import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { saveLanguageLesson } from "./save-language-lesson";

describe(saveLanguageLesson, () => {
  it("gives replaced sentences a fresh order budget without resetting it on a replay", async () => {
    const { lesson, sentence } = await languageLessonFixture();
    const workflowRunId = randomUUID();

    await prisma.lesson.update({
      data: { contentRunId: workflowRunId, contentStatus: "running", sentenceOrdersAttempts: 8 },
      where: { id: lesson.id },
    });

    const content = languageLessonDraft();

    const input = {
      content: { ...content, sentences: content.sentences.slice(0, 1) },
      lessonId: lesson.id,
      provenance: {
        generatedAt: new Date(),
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
      },
      sentenceIds: [sentence.id],
      skillId: null,
      steps: [],
      wordIds: [],
      workflowRunId,
    };

    await expect(saveLanguageLesson(input)).resolves.toBe(true);

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 0 });

    await expect(
      prisma.lessonSentence.findMany({ where: { lessonId: lesson.id } }),
    ).resolves.toMatchObject([{ ordersOwedAt: expect.any(Date), sentenceId: sentence.id }]);

    await prisma.lesson.update({ data: { sentenceOrdersAttempts: 3 }, where: { id: lesson.id } });

    await expect(saveLanguageLesson(input)).resolves.toBe(false);

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 3 });
  });
});
