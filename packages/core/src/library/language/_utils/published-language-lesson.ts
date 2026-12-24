import "server-only";
import { listOf, prisma, related } from "@zoonk/db";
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
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("contentStatus", "identityKey", "ownerId", "targetLanguage", "visibility")
    .include("sentences", (links) =>
      links
        .orderBy([(link) => link.position.asc(), (link) => link.sentenceId.asc()])
        .select("distractors", "explanation", "sentenceId", "translation", "translationDistractors")
        .include("sentence", (sentence) => sentence.select("romanization", "sentence")),
    )
    .include("steps", (steps) =>
      steps
        .where(CURRENT_STEPS)
        .orderBy((step) => step.position.asc())
        .select(
          "content",
          "id",
          "kind",
          "marks",
          "mediaAssetId",
          "model",
          "sentenceId",
          "skillId",
          "sourceId",
          "sourcePage",
          "version",
          "wordId",
        ),
    )
    .include("words", (links) =>
      links
        .orderBy([(link) => link.position.asc(), (link) => link.wordId.asc()])
        .select("distractors", "note", "translation", "wordId")
        .include("word", (word) => word.select("romanization", "word")),
    )
    .first();

  return (
    lesson && {
      ...lesson,
      sentences: lesson.sentences.map((link) => ({
        ...link,
        distractors: listOf(link.distractors),
        sentence: related(link.sentence),
        translationDistractors: listOf(link.translationDistractors),
      })),
      words: lesson.words.map((link) => ({
        ...link,
        distractors: listOf(link.distractors),
        word: related(link.word),
      })),
    }
  );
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
