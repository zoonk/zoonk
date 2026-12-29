import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { asc, db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { normalizeWordKey } from "../../../player/contracts/build-word-bank-options";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { spelledInAnyCase } from "./any-case";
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
  /** How each word is read in the lesson's lines, by the word as a tile shows it. */
  romanizations?: ReadonlyMap<string, string>;
  targetLanguage: string;
  texts: readonly string[];
};

function findBankWords({
  organizationId,
  targetLanguage,
  texts,
}: Omit<BankWordsInput, "provenance" | "romanizations">) {
  return db.query.words.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { organizationId, readingKey: "", targetLanguage, ...spelledInAnyCase(texts) },
  });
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
 * A shared word keeps the reading it has, but for one that sets its ending apart: "watashi-wa" for
 * "watashiwa".
 */
function improvesReading({
  romanization,
  stored,
}: {
  romanization: string | null | undefined;
  stored: string | null;
}): boolean {
  return (
    Boolean(romanization) &&
    romanization !== stored &&
    (stored === null || romanization?.replaceAll("-", "") === stored)
  );
}

/**
 * A tile shows its own text and only borrows its row's audio, so a bank word reuses a row that
 * differs only in case (a voiced one first). Lesson words keep rows of their exact text instead:
 * their screens show the row's text, and German "Sie" isn't "sie".
 */
export async function saveBankWords({
  organizationId,
  provenance,
  romanizations = new Map(),
  targetLanguage,
  texts,
}: BankWordsInput): Promise<Map<string, string>> {
  const toKey = (word: string) => normalizeWordKey({ language: targetLanguage, word });

  const readings = new Map([...romanizations].map(([word, read]) => [toKey(word), read]));

  const romanizationOf = (word: string) =>
    toStoredRomanization({
      language: targetLanguage,
      romanization: readings.get(toKey(word)) ?? null,
      text: word,
    });

  const existing = await findBankWords({ organizationId, targetLanguage, texts });
  const existingKeys = new Set(existing.map((row) => toKey(row.word)));

  const missing = uniqueByKey({
    language: targetLanguage,
    texts: inStoredScript({ targetLanguage, texts }),
  })
    .filter((word) => !existingKeys.has(toKey(word)))
    .map((word) => ({
      ...toProvenanceData(provenance),
      organizationId,
      romanization: romanizationOf(word),
      targetLanguage,
      word,
    }));

  if (missing.length > 0) {
    await db.insert(tables.words).values(missing).onConflictDoNothing();
  }

  await Promise.all(
    existing.flatMap((row) => {
      const romanization = romanizationOf(row.word);

      return improvesReading({ romanization, stored: row.romanization })
        ? [
            db
              .update(tables.words)
              .set({ romanization })
              .where(matching.words({ id: row.id, romanization: sameAs(row.romanization) })),
          ]
        : [];
    }),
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

  return db.transaction(async (tx) => {
    if (data.length === 0) {
      return new Map<string, string>();
    }

    await tx.insert(tables.words).values(data).onConflictDoNothing();

    const rows = await tx.query.words.findMany({
      where: {
        OR: data.map(({ readingKey: key, word }) => ({ readingKey: key, word })),
        organizationId,
        targetLanguage,
      },
    });

    const computed = computesRomanization(targetLanguage);

    await Promise.all(
      rows.flatMap((row) => {
        const romanization = data.find((item) => item.word === row.word)?.romanization;

        const changes = computed
          ? romanization && romanization !== row.romanization
          : improvesReading({ romanization, stored: row.romanization });

        if (!changes) {
          return [];
        }

        return [
          tx
            .update(tables.words)
            .set({ ...written, romanization })
            .where(matching.words({ id: row.id, romanization: sameAs(row.romanization) })),
        ];
      }),
    );

    const pronunciations = rows.flatMap((row) => {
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
    });

    if (pronunciations.length > 0) {
      await tx.insert(tables.wordPronunciations).values(pronunciations).onConflictDoNothing();
    }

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

  if (texts.length > 0) {
    await db
      .insert(tables.sentences)
      .values(
        texts.map((sentence) => ({
          ...written,
          organizationId,
          romanization: romanizationOf(sentence),
          sentence,
          targetLanguage,
        })),
      )
      .onConflictDoNothing();
  }

  const rows = await db.query.sentences.findMany({
    where: { organizationId, sentence: { in: [...texts] }, targetLanguage },
  });

  await Promise.all(
    rows.flatMap((row) => {
      const romanization = romanizationOf(row.sentence);

      return romanization && romanization !== row.romanization
        ? [
            db
              .update(tables.sentences)
              .set({ ...written, romanization })
              .where(eq(tables.sentences.id, row.id))
              .returning({ id: tables.sentences.id })
              .then(foundRow),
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
