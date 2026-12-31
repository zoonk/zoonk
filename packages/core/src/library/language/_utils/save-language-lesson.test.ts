import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../../_test-utils/generated-provenance";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { saveLanguageLesson } from "./save-language-lesson";

describe(saveLanguageLesson, () => {
  it("gives replaced sentences a fresh order budget without resetting it on a replay", async () => {
    const { lesson, sentence } = await languageLessonFixture();
    const workflowRunId = randomUUID();

    await db
      .update(tables.lessons)
      .set({ contentRunId: workflowRunId, contentStatus: "running", sentenceOrdersAttempts: 8 })
      .where(eq(tables.lessons.id, lesson.id));

    const content = languageLessonDraft();

    const input = {
      content: { ...content, sentences: content.sentences.slice(0, 1) },
      lessonId: lesson.id,
      provenance: generatedProvenance({ generatedAt: new Date() }),
      sentenceIds: [sentence.id],
      skillId: null,
      steps: [],
      targetLanguage: "en",
      wordIds: [],
      workflowRunId,
    };

    await expect(saveLanguageLesson(input)).resolves.toBe(true);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 0 });

    await expect(
      db.query.lessonSentences.findMany({ where: { lessonId: lesson.id } }),
    ).resolves.toMatchObject([{ ordersOwedAt: expect.any(Date), sentenceId: sentence.id }]);

    await db
      .update(tables.lessons)
      .set({ sentenceOrdersAttempts: 3 })
      .where(eq(tables.lessons.id, lesson.id));

    await expect(saveLanguageLesson(input)).resolves.toBe(false);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 3 });
  });
});
