import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getSilentAudioWhere } from "@zoonk/core/library/language/silent-audio";
import { type Lesson, asc, count, db, inArray, matching, tables } from "@zoonk/db";

export const MAX_MISSING_AUDIO_ROWS = 100;

const MAX_LESSONS_PER_ROW = 5;

const lessonLinkSelect = {
  columns: {},
  with: { lesson: { columns: { id: true, title: true } } },
} as const;

type LessonLink = { lesson: Pick<Lesson, "id" | "title"> };

function toMissingAudioResource({
  id,
  lessonCount,
  lessonLinks,
  targetLanguage,
  text,
}: {
  id: string;
  lessonCount: number;
  lessonLinks: LessonLink[];
  targetLanguage: string;
  text: string;
}) {
  return { id, lessonCount, lessons: lessonLinks.map((link) => link.lesson), targetLanguage, text };
}

export async function countMissingAudio() {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = await getSilentAudioWhere();

  const [words, sentences] = await Promise.all([
    db.$count(tables.words, matching.words(where)),
    db.$count(tables.sentences, matching.sentences(where)),
  ]);

  return words + sentences;
}

export type MissingAudioResource = Awaited<ReturnType<typeof listMissingAudio>>["words"][number];

export async function listMissingAudio() {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = await getSilentAudioWhere();

  const [words, wordTotal, sentences, sentenceTotal] = await Promise.all([
    db.query.words.findMany({
      limit: MAX_MISSING_AUDIO_ROWS,
      orderBy: (row) => [asc(row.targetLanguage), asc(row.word)],
      where,
      with: {
        lessonWords: {
          ...lessonLinkSelect,
          limit: MAX_LESSONS_PER_ROW,
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    db.$count(tables.words, matching.words(where)),
    db.query.sentences.findMany({
      limit: MAX_MISSING_AUDIO_ROWS,
      orderBy: (row) => [asc(row.targetLanguage), asc(row.sentence)],
      where,
      with: {
        lessonSentences: {
          ...lessonLinkSelect,
          limit: MAX_LESSONS_PER_ROW,
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    db.$count(tables.sentences, matching.sentences(where)),
  ]);

  // Counted for the listed words and sentences only: a relation `totals` would count every
  // word's and sentence's lessons.
  const [wordLessons, sentenceLessons] = await Promise.all([
    db
      .select({ lessons: count(), wordId: tables.lessonWords.wordId })
      .from(tables.lessonWords)
      .where(
        inArray(
          tables.lessonWords.wordId,
          words.map((word) => word.id),
        ),
      )
      .groupBy(tables.lessonWords.wordId),
    db
      .select({ lessons: count(), sentenceId: tables.lessonSentences.sentenceId })
      .from(tables.lessonSentences)
      .where(
        inArray(
          tables.lessonSentences.sentenceId,
          sentences.map((sentence) => sentence.id),
        ),
      )
      .groupBy(tables.lessonSentences.sentenceId),
  ]);

  const lessonsByWord = new Map(wordLessons.map((row) => [row.wordId, row.lessons]));

  const lessonsBySentence = new Map(sentenceLessons.map((row) => [row.sentenceId, row.lessons]));

  return {
    sentenceTotal,
    sentences: sentences.map((sentence) =>
      toMissingAudioResource({
        id: sentence.id,
        lessonCount: lessonsBySentence.get(sentence.id) ?? 0,
        lessonLinks: sentence.lessonSentences,
        targetLanguage: sentence.targetLanguage,
        text: sentence.sentence,
      }),
    ),
    wordTotal,
    words: words.map((word) =>
      toMissingAudioResource({
        id: word.id,
        lessonCount: lessonsByWord.get(word.id) ?? 0,
        lessonLinks: word.lessonWords,
        targetLanguage: word.targetLanguage,
        text: word.word,
      }),
    ),
  };
}
