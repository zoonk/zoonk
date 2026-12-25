import { db, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";

const provenance = () => ({
  model: "test",
  promptVersion: "test",
  runId: `test-${crypto.randomUUID()}`,
});

/** A Serbian lesson with a word, a sentence, a tile exercise and an explanation in Cyrillic. */
export async function serbianLessonFixture() {
  const organization = await organizationFixture();

  const [lesson, word, sentence] = await Promise.all([
    libraryLessonFixture({
      contentStatus: "completed",
      language: "en",
      targetLanguage: "sr",
      title: "Поздрави",
    }),
    wordFixture({
      organizationId: organization.id,
      romanization: "ljubav",
      targetLanguage: "sr",
      word: "љубав",
    }),
    sentenceFixture({
      organizationId: organization.id,
      romanization: "Dobar dan, Ljubljana.",
      sentence: "Добар дан, Љубљана.",
      targetLanguage: "sr",
    }),
  ]);

  await Promise.all([
    db
      .insert(tables.lessonWords)
      .values({
        distractors: ["мир", "чај"],
        lessonId: lesson.id,
        position: 0,
        translation: "love",
        wordId: word.id,
        ...provenance(),
      }),
    db
      .insert(tables.lessonSentences)
      .values({
        distractors: ["ноћ"],
        explanation: "Добар дан greets in the afternoon.",
        lessonId: lesson.id,
        position: 0,
        sentenceId: sentence.id,
        translation: "Good afternoon, Ljubljana.",
        translationDistractors: ["night"],
        ...provenance(),
      }),
  ]);

  await db.insert(tables.steps).values(
    [
      {
        content: { text: "**Љубав** means love. Say it with a soft љ.", title: "Љубав" },
        kind: "explanation" as const,
      },
      { kind: "vocabulary" as const, wordId: word.id },
      { kind: "translation" as const, wordId: word.id },
      { kind: "reading" as const, sentenceId: sentence.id },
      {
        content: {
          answers: ["љубав"],
          distractors: ["мир"],
          feedback: "Љубав is love.",
          question: "Fill in the blank",
          romanizations: { мир: "mir", љубав: "ljubav" },
          template: "Волим [BLANK].",
        },
        kind: "fillBlank" as const,
      },
    ].map((step, position) => ({
      content: {},
      ...step,
      lessonId: lesson.id,
      position,
      ...provenance(),
    })),
  );

  const steps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId: lesson.id },
  });

  return { lesson, steps };
}
