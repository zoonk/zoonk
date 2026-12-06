import { type StudyBlockDetail } from "../session-types";
import { type SayItSlot } from "./question-block-state";

/**
 * The block as an app that plays its say-it shows it: without the questions the say-it replaces,
 * and the say-it last. Without a say-it, or without a way to play it, the block is unchanged.
 */
export function getSayItRun({
  canSayIt,
  detail,
}: {
  canSayIt: boolean;
  detail: StudyBlockDetail;
}): { detail: StudyBlockDetail; sayIt: SayItSlot | null } {
  const { sayIt } = detail;

  if (!canSayIt || !sayIt) {
    return { detail, sayIt: null };
  }

  const questions = detail.questions.filter(
    (question) => !sayIt.replacesItemIds.includes(question.itemId),
  );

  return {
    detail: { ...detail, questions },
    sayIt: { answered: sayIt.answered !== null, index: questions.length },
  };
}
