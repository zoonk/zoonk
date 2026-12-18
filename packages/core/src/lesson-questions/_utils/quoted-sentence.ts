import { MAX_SAYING_LENGTH } from "../../profile/sayings/saying-contract";

const TRAILING_STOPS = /[\s.!?…]+$/u;

/**
 * The learner's own sentence, cut from their message as they wrote it: the buddy only points at
 * it, so a reworded sentence is never kept as theirs.
 */
export function findQuotedSentence({
  message,
  sentence,
}: {
  message: string;
  sentence: string;
}): string | null {
  const wanted = sentence.trim().replace(TRAILING_STOPS, "").toLowerCase();

  if (!wanted || wanted.length > MAX_SAYING_LENGTH) {
    return null;
  }

  const at = message.toLowerCase().indexOf(wanted);
  return at === -1 ? null : message.slice(at, at + wanted.length);
}
