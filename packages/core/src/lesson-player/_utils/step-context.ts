import {
  type LessonQuestionStepContext,
  type LessonScopeContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { withoutDrawingRequests } from "../../lesson-questions/_utils/drawing-requests";
import { isAnswerableStep } from "../lesson-run";
import { type PlayableLibraryStep } from "../playable-lesson";

export function toStepContext({
  step,
  stepNumber,
}: {
  step: PlayableLibraryStep;
  stepNumber: number;
}): LessonQuestionStepContext {
  return {
    answerable: isAnswerableStep(step),
    content: withoutDrawingRequests("exercise" in step ? step.exercise : step.content),
    kind: step.kind,
    sentence: null,
    stepNumber,
    word: null,
  };
}

function isTeachingStep(step: PlayableLibraryStep): boolean {
  return !isAnswerableStep(step) && !(step.kind === "hook" && step.content.variant === "guess");
}

/**
 * A screen's question also gets the screens that teach its idea, often after it, so the tutor can
 * explain what they explain. Other questions and guesses stay out: they hold answers. Numbers follow
 * the lesson, since the client's number counts retried screens again.
 */
export function getScreenSteps({
  activeStep,
  steps,
}: {
  activeStep: PlayableLibraryStep;
  steps: PlayableLibraryStep[];
}): Pick<LessonScopeContext, "lessonSteps" | "step"> {
  const numbered = steps.map((step, index) => ({
    active: step.id === activeStep.id,
    context: toStepContext({
      step: step.id === activeStep.id ? activeStep : step,
      stepNumber: index + 1,
    }),
    teaching: isTeachingStep(step),
  }));

  return {
    lessonSteps: numbered
      .filter(({ active, teaching }) => active || teaching)
      .map(({ context }) => context),
    step: numbered.find(({ active }) => active)?.context ?? null,
  };
}
