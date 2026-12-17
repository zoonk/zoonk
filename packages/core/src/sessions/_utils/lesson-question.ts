import "server-only";
import { type ChoiceItem } from "../../learner/_utils/choice-items";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { findPlayableStepRows } from "../../lesson-player/_utils/lesson-rows";
import { loadLessonReplays } from "../../mistakes/mistake-replay";
import { type LessonQuestion } from "../block-payload";
import { type GradedSessionAnswer } from "./session-items";

export function lessonQuestionItem(question: LessonQuestion): ChoiceItem {
  return {
    content: {
      context: null,
      fixedOrder: false,
      image: null,
      options: question.options.map(({ isCorrect, text }) => ({
        isCorrect,
        misconception: null,
        reason: "",
        text,
      })),
      question: question.question,
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    id: question.id,
    image: null,
    language: question.language,
    set: null,
    skillId: question.skillId,
  };
}

export function withLessonReason(
  graded: GradedSessionAnswer,
  question: LessonQuestion | null,
): GradedSessionAnswer {
  return question ? { ...graded, explanation: question.explanation } : graded;
}

/**
 * The lesson's own screen as the notebook's entry for a miss. An answer that names a step counts as
 * the lesson's, so the screen travels with the mistake instead. Null once the screen is gone: a
 * lesson's replaced screens are deleted a day later, and a practice can stay open longer.
 */
export async function loadLessonMiss({
  graded,
  question: { explanation, source, stepId },
  userId,
}: {
  graded: GradedSessionAnswer;
  question: LessonQuestion;
  userId: string;
}): Promise<LearnerAnswer["mistake"]> {
  if (graded.isCorrect || !source) {
    return null;
  }

  const rows = await findPlayableStepRows({ learnerVersions: false, stepIds: [stepId], userId });
  const replays = await loadLessonReplays(rows);
  const lesson = replays.get(stepId)?.[0];

  return lesson
    ? {
        questionText: source.question,
        snapshot: {
          ...source,
          answer: graded.snapshot.answer,
          explanation,
          replay: { kind: "lesson", lesson },
        },
      }
    : null;
}
