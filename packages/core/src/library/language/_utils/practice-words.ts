import "server-only";
import { prisma } from "@zoonk/db";
import { sentenceKey } from "../../activities/templates/_utils/language";
import { type SpokenWordResult } from "../spoken-answer-match";

export type SpokenPracticeWord = SpokenWordResult & {
  audioUrl: string | null;
  respelling: string | null;
  tip: string | null;
};

export async function findPracticeWords({
  learnerLanguage,
  lessonId,
  targetLanguage,
  texts,
}: {
  learnerLanguage?: string;
  lessonId?: string;
  targetLanguage: string;
  texts: readonly string[];
}) {
  const key = (text: string) => sentenceKey(text, targetLanguage);
  const keys = [...new Set(texts.map((text) => key(text)).filter(Boolean))];

  const rows =
    keys.length === 0
      ? []
      : await prisma.word.findMany({
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            audioUrl: true,
            id: true,
            lessonWords: {
              select: { pronunciation: true, pronunciationTip: true },
              where: { lessonId: lessonId ?? { in: [] } },
            },
            pronunciations: {
              select: { pronunciation: true, tip: true },
              where: { userLanguage: learnerLanguage ?? "" },
            },
            word: true,
          },
          where: {
            OR: [
              { readingKey: "" },
              ...(lessonId ? [{ lessonWords: { some: { lessonId } } }] : []),
            ],
            targetLanguage,
            word: { in: keys, mode: "insensitive" },
          },
        });

  const byWord = new Map<string, (typeof rows)[number]>();

  for (const row of rows) {
    const current = byWord.get(key(row.word));
    const linked = row.lessonWords.length > 0;

    const currentLinked = current && current.lessonWords.length > 0;

    if (
      !current ||
      (linked && !currentLinked) ||
      (linked === currentLinked && !current.audioUrl && row.audioUrl)
    ) {
      byWord.set(key(row.word), row);
    }
  }

  return (text: string) => byWord.get(key(text));
}

export async function loadPracticeWords({
  learnerLanguage,
  lessonId,
  targetLanguage,
  words,
}: {
  learnerLanguage: string;
  lessonId?: string;
  targetLanguage: string;
  words: readonly SpokenWordResult[];
}): Promise<SpokenPracticeWord[]> {
  const find = await findPracticeWords({
    learnerLanguage,
    lessonId,
    targetLanguage,
    texts: words.map((word) => word.text),
  });

  return words.map((word) => {
    const row = find(word.text);
    const link = row?.lessonWords[0];
    const guide = row?.pronunciations[0];

    return {
      ...word,
      audioUrl: row?.audioUrl ?? null,
      respelling: link?.pronunciation ?? guide?.pronunciation ?? null,
      tip: link?.pronunciation ? link.pronunciationTip : (guide?.tip ?? null),
    };
  });
}
