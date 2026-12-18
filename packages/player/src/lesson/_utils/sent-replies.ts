import { getAcceptedArrangeWordsText } from "@zoonk/core/player/contracts/arrange-words-answers";
import { wordSeparator } from "@zoonk/utils/string";
import { type LessonPlayerState } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { isLanguageStep } from "./lesson-steps";

/**
 * The reply the learner got right on a turn, as the accepted answer they built writes it. An answer
 * the server accepted from orders this copy of the lesson loaded without reads as its tiles do.
 */
export function getSentReply({
  answer,
  result,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  result: LessonStepResult | undefined;
  step: PlayableLibraryStep;
}): string | null {
  const sentence = isLanguageStep(step) ? step.exercise.sentence : null;

  if (step.kind !== "reply" || answer?.kind !== "reply" || !result?.isCorrect || !sentence) {
    return null;
  }

  const accepted = getAcceptedArrangeWordsText({
    kind: "reply",
    otherOrders: sentence.otherSentenceOrders,
    text: sentence.sentence,
    userWords: answer.arrangedWords,
  });

  if (accepted) {
    return accepted;
  }

  const options = step.exercise.wordBankOptions;

  return answer.arrangedWords
    .map((word) => options.find((option) => option.word === word)?.tileWord ?? word)
    .join(wordSeparator(sentence.sentence));
}

/**
 * What the learner sent on each turn this device has their right answer for, keyed by the reply
 * the conversation writes for that turn, so a later turn's thread shows their own words.
 */
export function getSentReplies(
  state: Pick<LessonPlayerState, "answers" | "results" | "steps">,
): ReadonlyMap<string, string> {
  const sent = new Map<string, string>();

  for (const [id, step] of Object.entries(state.steps)) {
    const reply = getSentReply({ answer: state.answers[id], result: state.results[id], step });
    const sentence = isLanguageStep(step) ? step.exercise.sentence : null;

    if (reply && sentence) {
      sent.set(sentence.sentence, reply);
    }
  }

  return sent;
}
