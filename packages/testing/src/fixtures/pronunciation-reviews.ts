import { type PronunciationReview, prisma } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { sentenceFixture } from "./words";

async function sentenceForWord(wordId: string) {
  const word = await prisma.orm.public.Word.where({ id: wordId }).firstOrThrow();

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

  return prisma.orm.public.PronunciationReview.create({
    dueAt: new Date(),
    language: "en",
    userLanguage: "pt",
    ...attrs,
    sentenceId,
  });
}
