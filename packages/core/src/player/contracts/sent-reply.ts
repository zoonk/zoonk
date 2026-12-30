import { wordSeparator } from "@zoonk/utils/string";
import {
  buildAcceptedArrangeWordSequences,
  matchesAcceptedArrangeWords,
} from "./arrange-words-answers";
import { type SerializedStep } from "./prepare-lesson-data";

type BuiltReply = { arrangedWords: string[]; exercise: SerializedStep };

/**
 * A reply as its tiles show it: each tile's label, without the sentence's capitals or punctuation. A
 * listening's tiles are its translation's, so that's the text that says whether words have spaces.
 */
export function writeReplyTiles({ arrangedWords, exercise }: BuiltReply): string {
  const { kind, sentence, wordBankOptions: options } = exercise;
  const text = kind === "listening" ? sentence?.translation : sentence?.sentence;

  return arrangedWords
    .map((word) => options.find((option) => option.word === word)?.tileWord ?? word)
    .join(wordSeparator(text ?? ""));
}

/** Tiles placed in an order of the learner's own read as each tile does, or not at all. */
function readReplyTiles({ arrangedWords, exercise }: BuiltReply): string | null {
  const readings = arrangedWords.map(
    (word) => exercise.wordBankOptions.find((option) => option.word === word)?.romanization,
  );

  return readings.length > 0 && readings.every(Boolean) ? readings.join(" ") : null;
}

export type SentReply = { romanization: string | null; text: string };

/** A right reply as the learner sent it: the lesson's own as it's written, another as its tiles show it. */
export function writeSentReply({ arrangedWords, exercise }: BuiltReply): SentReply | null {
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
    ? { romanization: sentence.romanization, text: sentence.sentence }
    : {
        romanization: readReplyTiles({ arrangedWords, exercise }),
        text: writeReplyTiles({ arrangedWords, exercise }),
      };
}
