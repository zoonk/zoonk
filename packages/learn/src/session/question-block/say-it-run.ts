import { type StudyBlockDetail } from "../session-types";
import { type SayItSlot } from "./question-block-state";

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
