import { wordSeparator } from "@zoonk/utils/string";
import { type PlayableSpokenAnswerStep } from "../../../lesson-player/playable-lesson";

/**
 * How a recording is heard when its line was covered: another right way to say it, such as a phrase
 * the learner was taught with the same meaning, is right too. Undefined for a line in view.
 */
export function readFromMemory({
  opened = false,
  step: { listening },
  usedHelp = opened ? false : undefined,
}: {
  /** The screen only plays covered, as one that opens a lesson does. */
  opened?: boolean;
  step: Pick<PlayableSpokenAnswerStep, "listening">;
  usedHelp?: boolean;
}): { otherLines: string[] } | undefined {
  const sentence = listening?.sentence;

  if (usedHelp !== false) {
    return undefined;
  }

  return {
    otherLines: sentence
      ? sentence.otherSentenceOrders.map((line) => line.join(wordSeparator(sentence.sentence)))
      : [],
  };
}
