import { type PronunciationReview, prisma } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { sentenceFixture } from "./words";

/** A sentence that holds the word, as a review's sentence would. */
async function sentenceForWord(wordId: string) {
  const word = await prisma.word.findUniqueOrThrow({ where: { id: wordId } });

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

  return prisma.pronunciationReview.create({
    data: { dueAt: new Date(), language: "en", userLanguage: "pt", ...attrs, sentenceId },
  });
}
