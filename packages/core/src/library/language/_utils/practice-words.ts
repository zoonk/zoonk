import "server-only";
import { asc, db } from "@zoonk/db";
import { trimPunctuation } from "@zoonk/utils/string";
import { sentenceKey } from "../../activities/templates/_utils/language";
import { type SpokenWordResult } from "../spoken-answer-match";
import { spelledInAnyCase } from "./any-case";
import { tellingRespelling } from "./telling-respelling";
import { type RomanizedLine, readWordSounds } from "./tile-romanizations";

export type SpokenPracticeWord = SpokenWordResult & {
  audioUrl: string | null;
  respelling: string | null;
  romanization: string | null;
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
      : await db.query.words.findMany({
          columns: { audioUrl: true, id: true, word: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: {
            OR: [{ readingKey: "" }, ...(lessonId ? [{ lessonWords: { lessonId } }] : [])],
            targetLanguage,
            ...spelledInAnyCase(keys),
          },
          with: {
            lessonWords: {
              columns: { pronunciation: true, pronunciationTip: true },
              where: { lessonId: lessonId ?? { in: [] } },
            },
            pronunciations: {
              columns: { pronunciation: true, tip: true },
              where: { userLanguage: learnerLanguage ?? "" },
            },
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

/** Each word to practice, named without the marks around it in the line, with its sound there. */
export async function loadPracticeWords({
  learnerLanguage,
  lessonId,
  line,
  targetLanguage,
  words,
}: {
  learnerLanguage: string;
  lessonId?: string;
  /** The line they're from, for one read in another script. */
  line?: RomanizedLine;
  targetLanguage: string;
  words: readonly SpokenWordResult[];
}): Promise<SpokenPracticeWord[]> {
  const find = await findPracticeWords({
    learnerLanguage,
    lessonId,
    targetLanguage,
    texts: words.map((word) => word.text),
  });

  const sounds = line ? readWordSounds([line]) : null;

  return words.map((word) => {
    const text = trimPunctuation(word.text);
    const row = find(word.text);
    const link = row?.lessonWords[0];
    const guide = row?.pronunciations[0];

    return {
      ...word,
      audioUrl: row?.audioUrl ?? null,
      respelling: tellingRespelling({
        respelling: link?.pronunciation ?? guide?.pronunciation,
        word: text,
      }),
      romanization: sounds?.get(text) ?? null,
      text,
      tip: link?.pronunciation ? link.pronunciationTip : (guide?.tip ?? null),
    };
  });
}
