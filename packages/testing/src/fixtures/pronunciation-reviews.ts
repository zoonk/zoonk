import { type PronunciationReview, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { sentenceFixture } from "./words";

async function sentenceForWord(wordId: string) {
  const word = foundRow(await db.query.words.findFirst({ where: { id: wordId } }));

  return sentenceFixture({
    organizationId: word.organizationId,
    sentence: `I said ${word.word} today.`,
    targetLanguage: word.targetLanguage,
  });
}

/** Said inside a sentence that holds the word unless `sentenceId` says otherwise (null: none). */
export async function pronunciationReviewFixture(
  attrs: FixtureAttrs<PronunciationReview> & Pick<PronunciationReview, "userId" | "wordId">,
) {
  const sentence = attrs.sentenceId === undefined ? await sentenceForWord(attrs.wordId) : null;
  const sentenceId = sentence ? sentence.id : attrs.sentenceId;

  return db
    .insert(tables.pronunciationReviews)
    .values({ dueAt: new Date(), language: "en", userLanguage: "pt", ...attrs, sentenceId })
    .returning()
    .then(foundRow);
}
