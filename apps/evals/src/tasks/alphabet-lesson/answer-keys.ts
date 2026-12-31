import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type PublishedAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { buildReadingLessonSteps } from "@zoonk/core/library/language/reading/reading-lesson-steps";

export function alphabetAnswerKeys({
  lesson,
  steps = buildReadingLessonSteps({ audioUrls: new Map(), content: lesson }),
}: {
  lesson: PublishedAlphabetLesson;
  steps?: ReturnType<typeof buildReadingLessonSteps>;
}) {
  return answerKeyEvidence((label) => ({
    lesson,
    matches: steps.flatMap((step, index) =>
      step.kind === "matchColumns" ? [label(step.content, `steps[${index}]`)] : [],
    ),
  }));
}
