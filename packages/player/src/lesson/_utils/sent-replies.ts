import { type SentReply, writeSentReply } from "@zoonk/core/player/contracts/sent-reply";
import { type LessonPlayerState } from "../lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { isLanguageStep } from "./lesson-steps";

/** The reply the learner got right on a turn, as they sent it. */
export function getSentReply({
  answer,
  result,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  result: LessonStepResult | undefined;
  step: PlayableLibraryStep;
}): SentReply | null {
  if (step.kind !== "reply" || answer?.kind !== "reply" || !result?.isCorrect) {
    return null;
  }

  return isLanguageStep(step)
    ? writeSentReply({ arrangedWords: answer.arrangedWords, exercise: step.exercise })
    : null;
}

/**
 * What the learner sent on each turn this device has their right answer for, keyed by the reply
 * the conversation writes for that turn, so a later turn's thread shows their own words.
 */
export function getSentReplies(
  state: Pick<LessonPlayerState, "answers" | "results" | "steps">,
): ReadonlyMap<string, SentReply> {
  const sent = new Map<string, SentReply>();

  for (const [id, step] of Object.entries(state.steps)) {
    const reply = getSentReply({ answer: state.answers[id], result: state.results[id], step });
    const sentence = isLanguageStep(step) ? step.exercise.sentence : null;

    if (reply && sentence) {
      sent.set(sentence.sentence, reply);
    }
  }

  return sent;
}
