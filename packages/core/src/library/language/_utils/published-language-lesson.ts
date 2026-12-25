import "server-only";
import { asc, db } from "@zoonk/db";
import { CURRENT_STEPS } from "../../lessons/lesson-versions";
import { ALPHABET_IDENTITY_PREFIX } from "../alphabet/alphabet-identity";
import { listStoredLanguageReviewScreens } from "./language-review-screens";

export type StoredLanguageLesson = NonNullable<
  Awaited<ReturnType<typeof findPublishedLanguageLesson>>
>;

/** Why a published language lesson can't take a drafted screen, or null when it can. */
export function findLanguageLessonSkip(lesson: StoredLanguageLesson | null): string | null {
  if (!lesson?.targetLanguage) {
    return "Not a language lesson.";
  }

  if (lesson.identityKey.startsWith(ALPHABET_IDENTITY_PREFIX)) {
    return "An alphabet lesson.";
  }

  if (lesson.contentStatus !== "completed" || lesson.steps.length === 0) {
    return "Not written yet.";
  }

  return null;
}

export async function findPublishedLanguageLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: {
        contentStatus: true,
        identityKey: true,
        ownerId: true,
        targetLanguage: true,
        visibility: true,
      },
      where: { id: lessonId },
      with: {
        sentences: {
          columns: {
            distractors: true,
            explanation: true,
            sentenceId: true,
            translation: true,
            translationDistractors: true,
          },
          orderBy: (row) => [asc(row.position), asc(row.sentenceId)],
          with: { sentence: { columns: { romanization: true, sentence: true } } },
        },
        steps: {
          columns: {
            content: true,
            id: true,
            kind: true,
            marks: true,
            mediaAssetId: true,
            model: true,
            sentenceId: true,
            skillId: true,
            sourceId: true,
            sourcePage: true,
            version: true,
            wordId: true,
          },
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
        },
        words: {
          columns: { distractors: true, note: true, translation: true, wordId: true },
          orderBy: (row) => [asc(row.position), asc(row.wordId)],
          with: { word: { columns: { romanization: true, word: true } } },
        },
      },
    })
    .then((row) => row ?? null);
}

export function taughtSentences(lesson: StoredLanguageLesson) {
  const taught = new Set(
    lesson.steps.filter((step) => step.kind !== "reply").map((step) => step.sentenceId),
  );

  return lesson.sentences.filter(({ sentenceId }) => taught.has(sentenceId));
}

export function toPublishedLanguageReviewScreens({
  lesson,
  screens,
}: {
  lesson: StoredLanguageLesson;
  screens: readonly Pick<
    StoredLanguageLesson["steps"][number],
    "content" | "kind" | "sentenceId" | "wordId"
  >[];
}) {
  const words = new Map(lesson.words.map((row) => [row.wordId, row]));
  const sentences = new Map(lesson.sentences.map((row) => [row.sentenceId, row]));

  return listStoredLanguageReviewScreens(
    lesson.targetLanguage ?? "und",
    screens.map((step) => {
      const word = step.wordId ? words.get(step.wordId) : undefined;
      const sentence = step.sentenceId ? sentences.get(step.sentenceId) : undefined;

      return {
        content: step.content,
        kind: step.kind,
        sentence: sentence ? { ...sentence, sentence: sentence.sentence.sentence } : null,
        word: word ? { ...word, ...word.word } : null,
      };
    }),
  );
}
