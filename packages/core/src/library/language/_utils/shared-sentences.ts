import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { copySentences, findSentenceCopies } from "../../../content-fixes/_utils/sentence-copies";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { getLineReadingKey } from "./line-readings";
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

/** The lessons that show a corrected line follow it, with the copies their screens keep of it. */
async function correctSentences({
  corrected,
  written,
}: {
  corrected: readonly { id: string; romanization: string }[];
  written: ReturnType<typeof toProvenanceData>;
}) {
  const sentenceId = { in: corrected.map(({ id }) => id) };

  const [copying, links] = await Promise.all([
    findSentenceCopies(db, [{ sentenceId }]),
    db.query.lessonSentences.findMany({ columns: { lessonId: true }, where: { sentenceId } }),
  ]);

  await db.transaction(async (tx) => {
    await Promise.all(
      corrected.map(({ id, romanization }) =>
        tx
          .update(tables.sentences)
          .set({ ...written, romanization })
          .where(eq(tables.sentences.id, id))
          .returning({ id: tables.sentences.id })
          .then(foundRow),
      ),
    );

    await copySentences(tx, copying);
  });

  revalidateCourseContent(links.map(({ lessonId }) => getLibraryLessonCacheTag(lessonId)));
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

  const corrected = rows.flatMap(({ id, romanization: stored, sentence }) => {
    const romanization = romanizationOf(sentence);
    return romanization && romanization !== stored ? [{ id, romanization }] : [];
  });

  if (corrected.length > 0) {
    await correctSentences({ corrected, written });
  }

  return new Map(rows.map((row) => [row.sentence, row.id]));
}
