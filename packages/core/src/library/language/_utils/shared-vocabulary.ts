import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { and, found, likePattern, or, prisma } from "@zoonk/db";
import { normalizeWordKey } from "../../../player/contracts/build-word-bank-options";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { computesRomanization, isInStoredScript, toStoredRomanization } from "./romanization";
import { readingKey } from "./word-reading";

type SharedVocabularyInput = {
  content: LanguageLessonContent;
  learnerLanguage: string;
  organizationId: string;
  provenance: LibraryProvenance;
  targetLanguage: string;
};

export type SharedVocabulary = {
  wordIdsByText: Map<string, string>;
  sentenceIdsByText: Map<string, string>;
};

type BankWordsInput = {
  organizationId: string;
  provenance: LibraryProvenance;
  targetLanguage: string;
  texts: readonly string[];
};

async function findBankWords({
  organizationId,
  targetLanguage,
  texts,
}: Omit<BankWordsInput, "provenance">) {
  return texts.length === 0
    ? []
    : prisma.orm.public.Word.where({ organizationId, readingKey: "", targetLanguage })
        .where((row) => or(...texts.map((text) => row.word.ilike(likePattern.equals(text)))))
        .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
        .all();
}

type WordRow = Awaited<ReturnType<typeof findBankWords>>[number];

function uniqueByKey({ language, texts }: { language: string; texts: readonly string[] }) {
  const byKey = texts.reduce((unique, text) => {
    const key = normalizeWordKey({ language, word: text });
    return unique.has(key) ? unique : unique.set(key, text);
  }, new Map<string, string>());

  return [...byKey.values()];
}

function pickRowByKey({ language, rows }: { language: string; rows: WordRow[] }) {
  return rows.reduce((picked, row) => {
    const key = normalizeWordKey({ language, word: row.word });
    const current = picked.get(key);
    return !current || (!current.audioUrl && row.audioUrl) ? picked.set(key, row) : picked;
  }, new Map<string, WordRow>());
}

/**
 * Serbian is stored in Cyrillic, so a Latin row would be a second copy of a word learners already
 * have; the lesson's code check sends such text back to its writer before it gets here.
 */
function inStoredScript({
  targetLanguage,
  texts,
}: {
  targetLanguage: string;
  texts: readonly string[];
}): string[] {
  return texts.filter((text) => isInStoredScript({ language: targetLanguage, text }));
}

/**
 * A tile shows its own text and only borrows its row's audio, so a bank word reuses a row that
 * differs only in case (a voiced one first). Lesson words keep rows of their exact text instead:
 * their screens show the row's text, and German "Sie" isn't "sie".
 */
export async function saveBankWords({
  organizationId,
  provenance,
  targetLanguage,
  texts,
}: BankWordsInput): Promise<Map<string, string>> {
  const toKey = (word: string) => normalizeWordKey({ language: targetLanguage, word });
  const existing = await findBankWords({ organizationId, targetLanguage, texts });
  const existingKeys = new Set(existing.map((row) => toKey(row.word)));

  await prisma.orm.public.Word.createAndCount(
    uniqueByKey({ language: targetLanguage, texts: inStoredScript({ targetLanguage, texts }) })
      .filter((word) => !existingKeys.has(toKey(word)))
      .map((word) => ({
        ...toProvenanceData(provenance),
        organizationId,
        readingKey: "",
        romanization: toStoredRomanization({
          language: targetLanguage,
          romanization: null,
          text: word,
        }),
        targetLanguage,
        word,
      })),
    { onConflict: "skip" },
  );

  const rows = pickRowByKey({
    language: targetLanguage,
    rows: await findBankWords({ organizationId, targetLanguage, texts }),
  });

  return new Map(
    texts.flatMap((text) => {
      const row = rows.get(toKey(text));
      return row ? [[text, row.id]] : [];
    }),
  );
}

async function saveWords({
  content,
  learnerLanguage,
  organizationId,
  provenance,
  targetLanguage,
}: SharedVocabularyInput) {
  const written = toProvenanceData(provenance);
  const cards = new Map(content.words.map((word) => [word.word, word]));

  const texts = inStoredScript({
    targetLanguage,
    texts: [...new Set(content.words.flatMap((word) => [word.word, ...word.distractors]))],
  });

  const data = texts.map((word) => {
    const card = cards.get(word);

    const romanization = toStoredRomanization({
      language: targetLanguage,
      romanization: card?.romanization ?? null,
      text: word,
    });

    const key = readingKey({
      language: targetLanguage,
      readingIpa: card?.readingIpa,
      romanization,
    });

    return {
      ...written,
      ...(key && card ? { meaning: card.translation, readingLanguage: learnerLanguage } : {}),
      organizationId,
      readingKey: key,
      romanization,
      targetLanguage,
      word,
    };
  });

  return prisma.transaction(async (tx) => {
    await tx.orm.public.Word.createAndCount(data, { onConflict: "skip" });

    const rows = await tx.orm.public.Word.where({ organizationId, targetLanguage })
      .where((row) =>
        or(
          ...data.map(({ readingKey: key, word }) =>
            and(row.readingKey.eq(key), row.word.eq(word)),
          ),
        ),
      )
      .all();

    const computed = computesRomanization(targetLanguage);

    await Promise.all(
      rows.flatMap((row) => {
        const romanization = data.find((item) => item.word === row.word)?.romanization;

        if (!romanization || romanization === row.romanization || (!computed && row.romanization)) {
          return [];
        }

        return [
          tx.orm.public.Word.where({ id: row.id, romanization: row.romanization }).updateAndCount({
            ...written,
            romanization,
          }),
        ];
      }),
    );

    await tx.orm.public.WordPronunciation.createAndCount(
      rows.flatMap((row) => {
        const card = cards.get(row.word);

        return card?.pronunciation
          ? [
              {
                ...written,
                pronunciation: card.pronunciation,
                tip: card.tip,
                userLanguage: learnerLanguage,
                wordId: row.id,
              },
            ]
          : [];
      }),
      { onConflict: "skip" },
    );

    return new Map(rows.map((row) => [row.word, row.id]));
  });
}

async function saveSentences({
  content,
  organizationId,
  provenance,
  targetLanguage,
}: SharedVocabularyInput) {
  const written = toProvenanceData(provenance);

  const romanizations = new Map(
    content.sentences.map((sentence) => [sentence.sentence, sentence.romanization]),
  );

  const texts = inStoredScript({
    targetLanguage,
    texts: content.sentences.map((sentence) => sentence.sentence),
  });

  const romanizationOf = (sentence: string) =>
    toStoredRomanization({
      language: targetLanguage,
      romanization: romanizations.get(sentence) ?? null,
      text: sentence,
    });

  await prisma.orm.public.Sentence.createAndCount(
    texts.map((sentence) => ({
      ...written,
      organizationId,
      romanization: romanizationOf(sentence),
      sentence,
      targetLanguage,
    })),
    { onConflict: "skip" },
  );

  const rows = await prisma.orm.public.Sentence.where((row) =>
    and(
      row.organizationId.eq(organizationId),
      row.sentence.in(texts),
      row.targetLanguage.eq(targetLanguage),
    ),
  ).all();

  await Promise.all(
    rows.flatMap((row) => {
      const romanization = romanizationOf(row.sentence);

      return romanization && romanization !== row.romanization
        ? [
            found(
              prisma.orm.public.Sentence.where({ id: row.id }).updateAll({
                ...written,
                romanization,
              }),
            ),
          ]
        : [];
    }),
  );

  return new Map(rows.map((row) => [row.sentence, row.id]));
}

export async function saveSharedVocabulary(
  input: SharedVocabularyInput,
): Promise<SharedVocabulary> {
  const [wordIdsByText, sentenceIdsByText] = await Promise.all([
    saveWords(input),
    saveSentences(input),
  ]);

  return { sentenceIdsByText, wordIdsByText };
}
