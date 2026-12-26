import { wordSeparator } from "@zoonk/utils/string";
import {
  buildAcceptedArrangeWordSequences,
  matchesAcceptedArrangeWords,
} from "./arrange-words-answers";
import { type SerializedStep } from "./prepare-lesson-data";

type BuiltReply = { arrangedWords: string[]; exercise: SerializedStep };

/** A reply as its tiles show it: each tile's label, without the sentence's capitals or punctuation. */
export function writeReplyTiles({ arrangedWords, exercise }: BuiltReply): string {
  const options = exercise.wordBankOptions;

  return arrangedWords
    .map((word) => options.find((option) => option.word === word)?.tileWord ?? word)
    .join(wordSeparator(exercise.sentence?.sentence ?? ""));
}

/** A right reply as the learner sent it: the lesson's own as it's written, another as its tiles show it. */
export function writeSentReply({ arrangedWords, exercise }: BuiltReply): string | null {
  const { sentence } = exercise;

  if (!sentence) {
    return null;
  }

  const accepted = buildAcceptedArrangeWordSequences({
    kind: "reply",
    otherOrders: [],
    text: sentence.sentence,
  });

  return matchesAcceptedArrangeWords(accepted, arrangedWords)
    ? sentence.sentence
    : writeReplyTiles({ arrangedWords, exercise });
}
