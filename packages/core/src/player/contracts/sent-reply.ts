import { wordSeparator } from "@zoonk/utils/string";
import { getAcceptedArrangeWordsText } from "./arrange-words-answers";
import { type SerializedStep } from "./prepare-lesson-data";

type BuiltReply = { arrangedWords: string[]; exercise: SerializedStep };

/** A reply as its tiles show it: each tile's label, without the sentence's capitals or punctuation. */
export function writeReplyTiles({ arrangedWords, exercise }: BuiltReply): string {
  const options = exercise.wordBankOptions;

  return arrangedWords
    .map((word) => options.find((option) => option.word === word)?.tileWord ?? word)
    .join(wordSeparator(exercise.sentence?.sentence ?? ""));
}

/**
 * A right reply as the learner sent it: as the accepted answer they built writes it, or as its
 * tiles show it when no listed answer matches (one the judge accepted, or orders not loaded yet).
 */
export function writeSentReply({ arrangedWords, exercise }: BuiltReply): string | null {
  const { sentence } = exercise;

  if (!sentence) {
    return null;
  }

  const accepted = getAcceptedArrangeWordsText({
    kind: "reply",
    otherOrders: sentence.otherSentenceOrders,
    text: sentence.sentence,
    userWords: arrangedWords,
  });

  return accepted ?? writeReplyTiles({ arrangedWords, exercise });
}
