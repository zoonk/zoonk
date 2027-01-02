import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { getLineReadingKey } from "./many-read-words";
import { isInStoredScript, toStoredRomanization } from "./romanization";

export type SharedVocabularyInput = {
  content: LanguageLessonContent;
  learnerLanguage: string;
  organizationId: string;
  provenance: LibraryProvenance;
  targetLanguage: string;
};

/**
 * Serbian is stored in Cyrillic, so a Latin row would be a second copy of a word learners already
 * have; the lesson's code check sends such text back to its writer before it gets here.
 */
export function inStoredScript({
  targetLanguage,
  texts,
}: {
  targetLanguage: string;
  texts: readonly string[];
}): string[] {
  return texts.filter((text) => isInStoredScript({ language: targetLanguage, text }));
}

/**
 * A line read the same way in every lesson takes the newest romanization, so a correction reaches
 * them all. One that holds a word with more than one reading is a row per reading instead.
 */
export async function saveSentences({
  content,
  manyRead,
  organizationId,
  provenance,
  targetLanguage,
}: SharedVocabularyInput & { manyRead: readonly string[] }) {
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

  if (texts.length === 0) {
    return new Map<string, string>();
  }

  const data = texts.map((sentence) => {
    const romanization = romanizationOf(sentence);

    return {
      ...written,
      organizationId,
      readingKey: getLineReadingKey({
        language: targetLanguage,
        line: sentence,
        manyRead,
        romanization,
      }),
      romanization,
      sentence,
      targetLanguage,
    };
  });

  await db.insert(tables.sentences).values(data).onConflictDoNothing();

  const rows = await db.query.sentences.findMany({
    where: {
      OR: data.map(({ readingKey: key, sentence }) => ({ readingKey: key, sentence })),
      organizationId,
      targetLanguage,
    },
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
