import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { findManyReadWords } from "../../../library/language/_utils/many-read-words";
import { wordReading } from "../../../library/language/_utils/word-reading";
import { translationDistractorEffects } from "../word-distractors";
import { declaredSentence, declaredWord, readVocabularyBank } from "./declared-vocabulary";
import { type ScreenList, type ScreenSnapshot, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { clipRequests } from "./vocabulary-clips";
import { type Declaration, declarationRomanization, pushScriptProblems } from "./vocabulary-rules";

function editSentence(
  row: ScreenSnapshot["sentences"][number],
  entry: Extract<NonNullable<ScreenList["sentences"]>[number], { id: string }>,
  { path, problems }: { path: string; problems: string[] },
) {
  const changed = (field: "distractors" | "translation" | "translationDistractors") =>
    entry[field] !== undefined && !isDeepStrictEqual(entry[field], row[field]);

  if (
    (changed("translation") || changed("translationDistractors")) &&
    !entry.otherTranslationOrders
  ) {
    problems.push(
      `${path}.otherTranslationOrders: review the accepted answers for the new translation or its tiles. Send [] when there are none.`,
    );
  }

  if (changed("distractors") && !entry.otherSentenceOrders) {
    problems.push(
      `${path}.otherSentenceOrders: review the accepted answers for the sentence's new tiles. Send [] when there are none.`,
    );
  }

  return {
    ...row,
    ...entry,
    ordersOwedAt:
      entry.otherSentenceOrders && entry.otherTranslationOrders ? null : row.ordersOwedAt,
  };
}

export function distractorEffects({
  list,
  wordRefs,
  words,
}: {
  list: ScreenList;
  wordRefs: Map<string, string>;
  words: ScreenSnapshot["words"];
}) {
  return (list.words ?? []).flatMap((entry) => {
    const wordId = wordRefs.get("id" in entry ? entry.id : entry.key);

    return entry.distractors && wordId
      ? translationDistractorEffects({ distractors: entry.distractors, wordId, words })
      : [];
  });
}

function link(
  problems: string[],
  refs: Map<string, string>,
  key: string,
  id: string,
  path: string,
) {
  if (refs.has(key) || [...refs.values()].includes(id)) {
    problems.push(`${path}: duplicate key or row. Keep one entry per shared row.`);
  }

  if (refs.has(id) && refs.get(id) !== id) {
    problems.push(`${path}.key: use a key distinct from another row ID.`);
  }

  refs.set(key, id);
  refs.set(id, id);
}

export async function resolveVocabulary(
  db: TransactionClient,
  {
    lesson,
    allocated,
    list,
    problems,
  }: { allocated?: StoredScreens; lesson: ScreenLesson; list: ScreenList; problems: string[] },
) {
  const { before, targetLanguage } = lesson;
  pushScriptProblems({ language: targetLanguage, list, problems });

  const romanize = (declared: Omit<Declaration, "language" | "problems">) =>
    declarationRomanization({ ...declared, language: targetLanguage, problems });

  const { bankSentences, bankWords, organization } = await readVocabularyBank(db, {
    lesson,
    list,
    problems,
  });

  const manyRead = await findManyReadWords({
    cards: list.words?.filter((entry) => "word" in entry),
    targetLanguage: targetLanguage ?? "",
    tx: db,
  });

  const { declareClip, media, mediaLinks } = clipRequests({
    organization,
    problems,
    targetLanguage,
  });

  const wordRefs = new Map<string, string>();
  const sentenceRefs = new Map<string, string>();

  const words =
    list.words?.flatMap((entry, index): ScreenSnapshot["words"] => {
      const path = `words[${String(index)}]`;

      if ("id" in entry) {
        const row = before.words.find(({ id }) => id === entry.id);

        if (row) {
          link(problems, wordRefs, row.id, row.id, path);
          return [{ ...row, ...entry, note: entry.note === undefined ? row.note : entry.note }];
        }

        problems.push(`${path}.id: use a current lesson word ID or declare its text with a key.`);
        return [];
      }

      if (!organization || !targetLanguage) {
        problems.push(`${path}.word: choose a lesson with a shared vocabulary language.`);
        return [];
      }

      const { key, reading, romanization, row } = declaredWord({
        bankWords,
        entry,
        learnerLanguage: lesson.language,
        path,
        problems,
        targetLanguage,
      });

      const id = row?.id ?? allocated?.after.words[index]?.id ?? randomUUID();

      if (!row?.audioUrl) {
        declareClip({
          create: !row,
          id,
          model: "Word",
          path: `${path}.word`,
          reading,
          readingKey: key,
          text: entry.word,
        });
      }

      link(problems, wordRefs, entry.key, id, path);

      return [
        {
          audioUrl: row?.audioUrl ?? null,
          distractors: entry.distractors,
          id,
          note: entry.note ?? null,
          organizationId: organization.id,
          pronunciation: entry.pronunciation ?? null,
          pronunciationTip: entry.pronunciationTip ?? null,
          romanization,
          translation: entry.translation,
          word: entry.word,
        },
      ];
    }) ?? before.words;

  const sentences =
    list.sentences?.flatMap((entry, index): ScreenSnapshot["sentences"] => {
      const path = `sentences[${String(index)}]`;

      if ("id" in entry) {
        const row = before.sentences.find(({ id }) => id === entry.id);

        if (row) {
          link(problems, sentenceRefs, row.id, row.id, path);

          return [editSentence(row, entry, { path, problems })];
        }

        problems.push(
          `${path}.id: use a current lesson sentence ID or declare its text with a key.`,
        );

        return [];
      }

      if (!organization || !targetLanguage) {
        problems.push(`${path}.sentence: choose a lesson with a shared vocabulary language.`);
        return [];
      }

      const { key: reading, row } = declaredSentence({
        bankSentences,
        entry,
        language: targetLanguage,
        manyRead,
        path,
        problems,
      });

      const romanization = romanize({ entry, model: "Sentence", path, row });

      const id = row?.id ?? allocated?.after.sentences[index]?.id ?? randomUUID();

      if (!row?.audioUrl) {
        declareClip({
          create: !row,
          id,
          model: "Sentence",
          path: `${path}.sentence`,
          reading: wordReading({ readingKey: reading, romanization }),
          readingKey: reading,
          text: entry.sentence,
        });
      }

      link(problems, sentenceRefs, entry.key, id, path);
      const { key: _key, ...fields } = entry;

      return [
        {
          ...fields,
          audioUrl: row?.audioUrl ?? null,
          id,
          ordersOwedAt: list.screens.some(
            (screen) =>
              "kind" in screen && screen.kind === "reply" && screen.sentence === entry.key,
          )
            ? (allocated?.after.sentences[index]?.ordersOwedAt ?? new Date().toISOString())
            : null,
          organizationId: organization.id,
          romanization,
        },
      ];
    }) ?? before.sentences;

  for (const row of words) {
    wordRefs.set(row.id, row.id);
  }

  for (const row of sentences) {
    sentenceRefs.set(row.id, row.id);
  }

  return { media, mediaLinks, sentenceRefs, sentences, wordRefs, words };
}
