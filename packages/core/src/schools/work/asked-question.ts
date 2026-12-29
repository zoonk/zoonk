import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { listSituationQuestions } from "./situation-questions";

/** A lesson's question as it reads: what a teacher sees beside each answer to it. */
export const askedQuestionSchema = z.object({
  correctAnswer: z.string().nullable(),
  format: z.string(),
  /** The lesson screen's id. */
  id: uuidSchema(),
  /** Empty unless the student picks one of a few texts. */
  options: z.array(z.string()),
  question: z.string(),
});

export type AskedQuestion = z.infer<typeof askedQuestionSchema>;

function getOptions(step: PlayableLibraryStep): string[] {
  if (step.kind === "check") {
    return step.content.options.map((option) => option.text);
  }

  return step.kind === "activity" && step.content.check.kind === "choice"
    ? step.content.check.options.map((option) => option.text)
    : [];
}

function toAskedQuestion(step: PlayableLibraryStep): AskedQuestion | null {
  const question = getStepQuestion(step);

  return question
    ? {
        correctAnswer: getStepSampleAnswer(step),
        format: step.kind,
        id: step.id,
        options: getOptions(step),
        question,
      }
    : null;
}

/** What a screen asks, one by one. None for a screen that asks nothing. */
export function listAskedQuestions(step: PlayableLibraryStep): AskedQuestion[] {
  const situations = listSituationQuestions(step);

  if (situations) {
    return situations.map(({ groupId: _group, situationId: _situation, ...question }) => question);
  }

  const question = toAskedQuestion(step);
  return question ? [question] : [];
}
