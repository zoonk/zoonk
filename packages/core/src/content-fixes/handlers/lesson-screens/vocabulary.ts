import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { readingKey } from "../../../library/language/_utils/word-reading";
import { translationDistractorEffects } from "../word-distractors";
import { type ScreenList, type ScreenSnapshot, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { clipRequests } from "./vocabulary-clips";
import { type Declaration, declarationRomanization, pushScriptProblems } from "./vocabulary-rules";

async function readVocabularyBank(
  db: TransactionClient,
  { lesson, list, problems }: { lesson: ScreenLesson; list: ScreenList; problems: string[] },
) {
  const { before, targetLanguage } = lesson;
  const declaredWords = list.words?.flatMap((row) => ("word" in row ? [row.word] : [])) ?? [];

  const declaredSentences =
    list.sentences?.flatMap((row) => ("sentence" in row ? [row.sentence] : [])) ?? [];

  if (new Set(declaredWords).size !== declaredWords.length) {
    problems.push("words: declare each shared word only once.");
  }

  if (new Set(declaredSentences).size !== declaredSentences.length) {
    problems.push("sentences: declare each shared sentence only once.");
  }

  const org = before.words[0]?.organizationId ?? before.sentences[0]?.organizationId;

  const organization =
    declaredWords.length + declaredSentences.length > 0
      ? await db.query.organizations.findFirst({
          columns: { id: true, slug: true },
          where: org ? { id: org } : { slug: AI_ORG_SLUG },
        })
      : null;

  const scope = organization && {
    organizationId: organization.id,
    targetLanguage: targetLanguage ?? "",
  };

  const [bankWords, bankSentences] = await Promise.all([
    scope && declaredWords.length > 0
      ? db.query.words.findMany({ where: { ...scope, word: { in: [...declaredWords] } } })
      : [],
    scope && declaredSentences.length > 0
      ? db.query.sentences.findMany({
          where: { ...scope, sentence: { in: [...declaredSentences] } },
        })
      : [],
  ]);

  return { bankSentences, bankWords, organization: organization ?? null };
}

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

function declaredWord({
  bankWords,
  entry,
  learnerLanguage,
  path,
  problems,
  targetLanguage,
}: {
  bankWords: Awaited<ReturnType<typeof readVocabularyBank>>["bankWords"];
  entry: Extract<NonNullable<ScreenList["words"]>[number], { key: string }>;
  learnerLanguage: string;
  path: string;
  problems: string[];
  targetLanguage: string;
}) {
  const key = readingKey({
    language: targetLanguage,
    readingIpa: entry.readingIpa,
    romanization: entry.romanization ?? null,
  });

  const row = bankWords.find(
    (candidate) => candidate.word === entry.word && candidate.readingKey === key,
  );

  if ((key || entry.pronunciationTip) && !entry.pronunciation) {
    problems.push(`${path}.pronunciation: give the guide for this reading.`);
  }

  if (
    !key &&
    bankWords.some((candidate) => candidate.word === entry.word && candidate.readingKey)
  ) {
    problems.push(`${path}: specify readingIpa for this spelling.`);
  }

  const romanization = declarationRomanization({
    entry,
    language: targetLanguage,
    model: "Word",
    path,
    problems,
    row,
  });

  const reading = key
    ? {
        ...(key.startsWith("ipa:") ? { ipa: key.slice("ipa:".length) } : {}),
        learnerLanguage,
        pronunciation: entry.pronunciation ?? null,
        romanization,
        translation: entry.translation,
      }
    : undefined;

  return { key, reading, romanization, row };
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

      const row = bankSentences.find((candidate) => candidate.sentence === entry.sentence);

      if (!organization || !targetLanguage) {
        problems.push(`${path}.sentence: choose a lesson with a shared vocabulary language.`);
        return [];
      }

      const id = row?.id ?? allocated?.after.sentences[index]?.id ?? randomUUID();

      if (!row?.audioUrl) {
        declareClip({
          create: !row,
          id,
          model: "Sentence",
          path: `${path}.sentence`,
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
          romanization: romanize({ entry, model: "Sentence", path, row }),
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
