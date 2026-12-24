import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { saveLanguageLesson } from "./save-language-lesson";

describe(saveLanguageLesson, () => {
  it("gives replaced sentences a fresh order budget without resetting it on a replay", async () => {
    const { lesson, sentence } = await languageLessonFixture();
    const workflowRunId = randomUUID();

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({
        contentRunId: workflowRunId,
        contentStatus: "running",
        sentenceOrdersAttempts: 8,
      }),
    );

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
      prisma.orm.public.Lesson.where({ id: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 0 });

    await expect(
      prisma.orm.public.LessonSentence.where({ lessonId: lesson.id }).all(),
    ).resolves.toMatchObject([{ ordersOwedAt: expect.any(Date), sentenceId: sentence.id }]);

    await found(
      prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({ sentenceOrdersAttempts: 3 }),
    );

    await expect(saveLanguageLesson(input)).resolves.toBe(false);

    await expect(
      prisma.orm.public.Lesson.where({ id: lesson.id }).firstOrThrow(),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 3 });
  });

  it("marks each plan reading the lesson's skill changed content once, and nothing on a replay", async () => {
    const workflowRunId = randomUUID();

    const [skill, lesson] = await Promise.all([
      skillFixture(),
      libraryLessonFixture({
        contentRunId: workflowRunId,
        contentStatus: "running",
        language: "pt",
        targetLanguage: "en",
      }),
    ]);

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    const input = {
      content: languageLessonDraft(),
      lessonId: lesson.id,
      provenance: {
        generatedAt: new Date(),
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
      },
      sentenceIds: [],
      skillId: skill.id,
      steps: [
        {
          content: { text: "Recognize a rent question", title: "Rent" },
          kind: "explanation" as const,
          sentenceId: null,
          wordId: null,
        },
      ],
      wordIds: [],
      workflowRunId,
    };

    await expect(saveLanguageLesson(input)).resolves.toBe(true);
    await expect(saveLanguageLesson(input)).resolves.toBe(false);
  });
});
