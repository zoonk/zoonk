import { wordSeparator } from "@zoonk/utils/string";
import { type PlayableSpokenAnswerStep } from "../../../lesson-player/playable-lesson";
import { type LineMeaning } from "./judge-meaning";

/**
 * What a recording was asked to say when its line was covered: anything with that meaning is right.
 * Undefined for a line in view, which is only right as written.
 */
export function readFromMemory({
  opened = false,
  step: { content, listening },
  usedHelp = opened ? false : undefined,
}: {
  /** The screen only plays covered, as one that opens a lesson does. */
  opened?: boolean;
  step: Pick<PlayableSpokenAnswerStep, "content" | "listening">;
  usedHelp?: boolean;
}): LineMeaning | undefined {
  const sentence = listening?.sentence;

  if (usedHelp !== false) {
    return undefined;
  }

  return {
    asked: content.translation ?? content.prompt,
    otherLines: sentence
      ? sentence.otherSentenceOrders.map((line) => line.join(wordSeparator(sentence.sentence)))
      : [],
    translates: content.translation !== undefined,
  };
}
