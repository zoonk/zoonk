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

  if (!sayIt) {
    return { detail, sayIt: null };
  }

  const replaced = (question: StudyBlockDetail["questions"][number]) =>
    sayIt.replacesItemIds.includes(question.itemId);

  const questions = detail.questions.filter((question) => !replaced(question));

  if (!canSayIt) {
    // Its questions take the say-it's place, so a device that stops being able to say it mid-block
    // keeps every question it already answered where it was.
    return {
      detail: { ...detail, questions: [...questions, ...detail.questions.filter(replaced)] },
      sayIt: null,
    };
  }

  return {
    detail: { ...detail, questions },
    sayIt: { answered: sayIt.answered !== null, index: questions.length },
  };
}
