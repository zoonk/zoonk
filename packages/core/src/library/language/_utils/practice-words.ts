import "server-only";
import { asc, db } from "@zoonk/db";
import { trimPunctuation } from "@zoonk/utils/string";
import { sentenceKey } from "../../activities/templates/_utils/language";
import { type SpokenWordResult } from "../spoken-answer-match";
import { spelledInAnyCase } from "./any-case";
import { tellingRespelling } from "./telling-respelling";
import { type RomanizedLine, readWordSounds } from "./tile-romanizations";
import { lineReadingKey } from "./word-reading";

export type SpokenPracticeWord = SpokenWordResult & {
  audioUrl: string | null;
  respelling: string | null;
  romanization: string | null;
  tip: string | null;
};

export async function findPracticeWords({
  learnerLanguage,
  lessonId,
  line,
  targetLanguage,
  texts,
}: {
  learnerLanguage?: string;
  lessonId?: string;
  /** The line they're from, which settles a word with more than one reading. */
  line?: RomanizedLine | null;
  targetLanguage: string;
  texts: readonly string[];
}) {
  const key = (text: string) => sentenceKey(text, targetLanguage);
  const keys = [...new Set(texts.map((text) => key(text)).filter(Boolean))];

  const readings = new Map(
    [...(line ? readWordSounds([line]) : [])].map(([word, sound]) => [
      key(word),
      lineReadingKey(sound),
    ]),
  );

  const rows =
    keys.length === 0
      ? []
      : await db.query.words.findMany({
          columns: { audioUrl: true, id: true, readingKey: true, word: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: {
            OR: [
              { readingKey: { in: ["", ...readings.values()] } },
              ...(lessonId ? [{ lessonWords: { lessonId } }] : []),
            ],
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

  type Row = (typeof rows)[number];

  /** The line's own reading, then the lesson's word, then the spelling every lesson shares. */
  const toRank = (row: Row) => {
    if (row.readingKey && row.readingKey === readings.get(key(row.word))) {
      return 2;
    }

    return row.lessonWords.length > 0 ? 1 : 0;
  };

  const byWord = new Map<string, Row>();

  for (const row of rows) {
    const current = byWord.get(key(row.word));
    const isShared = row.readingKey === "" || toRank(row) > 0;
    const gain = current ? toRank(row) - toRank(current) : 1;

    if (isShared && (gain > 0 || (gain === 0 && !current?.audioUrl && row.audioUrl))) {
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
    line,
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
