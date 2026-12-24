import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getSilentAudioWhere } from "@zoonk/core/library/language/silent-audio";
import { type Lesson, countRows, prisma, related } from "@zoonk/db";

export const MAX_MISSING_AUDIO_ROWS = 100;

const MAX_LESSONS_PER_ROW = 5;

type LessonLink = { lesson: Pick<Lesson, "id" | "title"> | null };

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
  return {
    id,
    lessonCount,
    lessons: lessonLinks.map((link) => related(link.lesson)),
    targetLanguage,
    text,
  };
}

export const countMissingAudio = cacheAdminData(async () => {
  const where = await getSilentAudioWhere();

  const [words, sentences] = await Promise.all([
    countRows(prisma.orm.public.Word.where(where)),
    countRows(prisma.orm.public.Sentence.where(where)),
  ]);

  return words + sentences;
});

const cachedListMissingAudio = cacheAdminData(async () => {
  const where = await getSilentAudioWhere();

  const [words, wordTotal, sentences, sentenceTotal] = await Promise.all([
    prisma.orm.public.Word.where(where)
      .orderBy([(word) => word.targetLanguage.asc(), (word) => word.word.asc()])
      .limit(MAX_MISSING_AUDIO_ROWS)
      .include("lessonWords", (links) =>
        links
          .orderBy((link) => link.createdAt.asc())
          .limit(MAX_LESSONS_PER_ROW)
          .select("lessonId")
          .include("lesson", (lesson) => lesson.select("id", "title")),
      )
      .all(),
    countRows(prisma.orm.public.Word.where(where)),
    prisma.orm.public.Sentence.where(where)
      .orderBy([(sentence) => sentence.targetLanguage.asc(), (sentence) => sentence.sentence.asc()])
      .limit(MAX_MISSING_AUDIO_ROWS)
      .include("lessonSentences", (links) =>
        links
          .orderBy((link) => link.createdAt.asc())
          .limit(MAX_LESSONS_PER_ROW)
          .select("lessonId")
          .include("lesson", (lesson) => lesson.select("id", "title")),
      )
      .all(),
    countRows(prisma.orm.public.Sentence.where(where)),
  ]);

  const [wordLessons, sentenceLessons] = await Promise.all([
    prisma.orm.public.LessonWord.where((link) => link.wordId.in(words.map((word) => word.id)))
      .groupBy("wordId")
      .aggregate((aggregate) => ({ lessons: aggregate.count() })),
    prisma.orm.public.LessonSentence.where((link) =>
      link.sentenceId.in(sentences.map((sentence) => sentence.id)),
    )
      .groupBy("sentenceId")
      .aggregate((aggregate) => ({ lessons: aggregate.count() })),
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
});

export type MissingAudioResource = Awaited<ReturnType<typeof listMissingAudio>>["words"][number];

export async function listMissingAudio() {
  return cachedListMissingAudio();
}
