import { type TransactionClient } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { getLineReadingKey } from "../../../library/language/_utils/many-read-words";
import { readingKey } from "../../../library/language/_utils/word-reading";
import { type ScreenList } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { declarationRomanization } from "./vocabulary-rules";

export async function readVocabularyBank(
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

export function declaredWord({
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
    bankWords.some(({ meaning, readingKey: read, word }) => word === entry.word && read && meaning)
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
        romanization,
        translation: entry.translation,
      }
    : undefined;

  return { key, reading, romanization, row };
}

/** A sentence with more than one reading is a row for each, found by the romanization sent. */
export function declaredSentence({
  bankSentences,
  entry,
  language,
  manyRead,
  path,
  problems,
}: {
  bankSentences: Awaited<ReturnType<typeof readVocabularyBank>>["bankSentences"];
  entry: Extract<NonNullable<ScreenList["sentences"]>[number], { key: string }>;
  language: string;
  manyRead: readonly string[];
  path: string;
  problems: string[];
}) {
  const rows = bankSentences.filter((candidate) => candidate.sentence === entry.sentence);

  if (entry.romanization === undefined && rows.length > 1) {
    problems.push(`${path}.romanization: say which reading of this sentence the lesson teaches.`);
  }

  const key =
    entry.romanization === undefined
      ? (rows[0]?.readingKey ?? "")
      : getLineReadingKey({
          language,
          line: entry.sentence,
          manyRead,
          romanization: entry.romanization,
        });

  return { key, row: rows.find((candidate) => candidate.readingKey === key) };
}
