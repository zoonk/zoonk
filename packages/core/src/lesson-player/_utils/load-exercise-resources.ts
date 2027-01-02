import "server-only";
import { type TransactionClient, desc } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { spelledInAnyCase } from "../../library/language/_utils/any-case";
import { readPhrase } from "../../library/language/_utils/read-phrase";
import { tellingRespelling } from "../../library/language/_utils/telling-respelling";
import { LATIN_READING } from "../../library/language/_utils/word-reading";
import {
  listTargetBankWords,
  normalizeWordKey,
} from "../../player/contracts/build-word-bank-options";
import { readLineSounds } from "../../player/contracts/prepare-lesson-data";
import { type PlayableWordHints } from "../playable-lesson";
import { type LessonPairResources, type ScreenRow } from "./playable-step";

export const NO_RESOURCES: LessonPairResources = {
  distractorWords: [],
  lessonSentences: [],
  lessonWords: [],
  wordHints: new Map(),
};

export type ExerciseLesson = { id: string; language: string; targetLanguage: string | null };

type WordRow = {
  audioUrl: string | null;
  id: string;
  pronunciations: { pronunciation: string; tip: string | null }[];
  romanization: string | null;
  word: string;
};

function toWordData({
  distractors,
  pronunciation,
  translation,
  word,
}: {
  distractors: string[];
  pronunciation: string | null;
  translation: string;
  word: WordRow;
}) {
  return {
    audioUrl: word.audioUrl,
    distractors,
    id: word.id,
    pronunciation: tellingRespelling({
      respelling: pronunciation ?? word.pronunciations[0]?.pronunciation,
      word: word.word,
    }),
    romanization: word.romanization,
    translation,
    word: word.word,
  };
}

async function loadTargetWords({
  targetLanguage,
  texts,
  tx,
}: {
  targetLanguage: string;
  texts: readonly string[];
  tx: TransactionClient;
}) {
  if (texts.length === 0) {
    return [];
  }

  // Later rows win a tile's merged audio, so the oldest voiced spelling comes last.
  return tx.query.words.findMany({
    columns: {
      audioUrl: true,
      id: true,
      readingKey: true,
      romanization: true,
      targetLanguage: true,
      word: true,
    },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      OR: [{ readingKey: "" }, { readingKey: { like: `${LATIN_READING}%` } }],
      targetLanguage,
      ...spelledInAnyCase([...new Set(texts)]),
    },
  });
}

type TargetWord = Awaited<ReturnType<typeof loadTargetWords>>[number];

type LessonScreens = { lesson: ExerciseLesson; rows: ScreenRow[] };

async function findLessonLinks({
  lessons,
  tx,
}: {
  lessons: readonly ExerciseLesson[];
  tx: TransactionClient;
}) {
  const lessonId = { in: lessons.map((lesson) => lesson.id) };
  const userLanguage = { in: [...new Set(lessons.map((lesson) => lesson.language))] };

  const [words, sentences] = await readDatabaseFacts(
    tx,
    () =>
      tx.query.lessonWords.findMany({
        orderBy: { position: "asc" },
        where: { lessonId },
        with: { word: { with: { pronunciations: { where: { userLanguage } } } } },
      }),
    () =>
      tx.query.lessonSentences.findMany({
        orderBy: { position: "asc" },
        where: { lessonId },
        with: { sentence: true },
      }),
  );

  const wordsByLesson = Map.groupBy(words, (link) => link.lessonId);
  const sentencesByLesson = Map.groupBy(sentences, (link) => link.lessonId);

  return ({ id, language }: ExerciseLesson) => ({
    lessonSentences: sentencesByLesson.get(id) ?? [],
    lessonWords: (wordsByLesson.get(id) ?? []).map((link) => ({
      ...link,
      word: {
        ...link.word,
        pronunciations: link.word.pronunciations.filter((item) => item.userLanguage === language),
      },
    })),
  });
}

type LessonLinks = ReturnType<Awaited<ReturnType<typeof findLessonLinks>>>;

function listOfferedWords({
  links: { lessonSentences, lessonWords },
  rows,
}: {
  links: LessonLinks;
  rows: ScreenRow[];
}): string[] {
  const bankWords = listTargetBankWords({
    sentences: new Map(
      lessonSentences.map((link) => [
        link.sentenceId,
        { distractors: link.distractors, sentence: link.sentence.sentence },
      ]),
    ),
    steps: rows,
  });

  return [...lessonWords.flatMap((link) => link.distractors), ...bankWords];
}

function toLessonResources({
  links: { lessonSentences, lessonWords },
  offered,
  targetLanguage,
  targetWords,
}: {
  links: LessonLinks;
  offered: readonly string[];
  targetLanguage: string;
  targetWords: readonly TargetWord[];
}): LessonPairResources {
  const lineSounds = readLineSounds(lessonSentences.map(({ sentence }) => sentence));

  const words = lessonWords
    .map((link) => toWordData(link))
    .map((word) => ({
      ...word,
      romanization: readPhrase({ romanizations: lineSounds, text: word.word }) ?? word.romanization,
    }));

  const taught = new Set(words.map(({ word }) => word.toLowerCase()));
  const keyOf = (word: string) => normalizeWordKey({ language: targetLanguage, word });
  const shown = new Set(offered.map((word) => keyOf(word)));
  const shownWords = targetWords.filter(({ word }) => shown.has(keyOf(word)));

  return {
    distractorWords: shownWords.filter(
      ({ readingKey, word }) => readingKey === "" && !taught.has(word.toLowerCase()),
    ),
    lessonSentences: lessonSentences.map((link) => ({
      audioUrl: link.sentence.audioUrl,
      distractors: link.distractors,
      explanation: link.explanation,
      id: link.sentence.id,
      otherSentenceOrders: link.otherSentenceOrders,
      otherTranslationOrders: link.otherTranslationOrders,
      romanization: link.sentence.romanization,
      sentence: link.sentence.sentence,
      translation: link.translation,
      translationDistractors: link.translationDistractors,
    })),
    lessonWords: words,
    readTiles: shownWords.filter(({ readingKey }) => readingKey !== ""),
    wordHints: new Map(
      lessonWords.flatMap((link): [string, PlayableWordHints][] => {
        const note = link.note ?? null;

        const pronunciationTip =
          link.pronunciation === null
            ? (link.word.pronunciations[0]?.tip ?? null)
            : link.pronunciationTip;

        return note || pronunciationTip ? [[link.wordId, { note, pronunciationTip }]] : [];
      }),
    ),
  };
}

export async function loadExerciseResources({
  forCompletion = false,
  lessons,
  tx,
}: {
  forCompletion?: boolean;
  lessons: readonly LessonScreens[];
  tx: TransactionClient;
}): Promise<ReadonlyMap<string, LessonPairResources>> {
  const taught = lessons.filter(
    ({ lesson, rows }) => lesson.targetLanguage && rows.some((row) => row.wordId || row.sentenceId),
  );

  if (taught.length === 0) {
    return new Map();
  }

  const linksOf = await findLessonLinks({ lessons: taught.map(({ lesson }) => lesson), tx });

  const linked = taught.map(({ lesson, rows }) => {
    const links = linksOf(lesson);

    return {
      lessonId: lesson.id,
      links,
      offered: forCompletion ? [] : listOfferedWords({ links, rows }),
      targetLanguage: lesson.targetLanguage ?? "",
    };
  });

  const byLanguage = Map.groupBy(linked, ({ targetLanguage }) => targetLanguage);

  const targetWords = await readDatabaseFacts(
    tx,
    ...[...byLanguage].map(
      ([targetLanguage, group]) =>
        () =>
          loadTargetWords({ targetLanguage, texts: group.flatMap(({ offered }) => offered), tx }),
    ),
  );

  const wordsByLanguage = Map.groupBy(targetWords.flat(), (word) => word.targetLanguage);

  return new Map(
    linked.map(({ lessonId, links, offered, targetLanguage }) => [
      lessonId,
      toLessonResources({
        links,
        offered,
        targetLanguage,
        targetWords: wordsByLanguage.get(targetLanguage) ?? [],
      }),
    ]),
  );
}
