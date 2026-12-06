import { type LessonQuestionStepContext } from "./lesson-question-context";

function isGuess(step: LessonQuestionStepContext | null | undefined): boolean {
  const content = step?.content;

  return (
    step?.kind === "hook" &&
    typeof content === "object" &&
    content !== null &&
    "variant" in content &&
    content.variant === "guess"
  );
}

/** `practitioner`: the learner works in the field the screen teaches, so it's written for a colleague. */
export function getLessonScreenVariants({
  context,
  practitioner = false,
}: {
  context: { scope: { kind: string }; step?: LessonQuestionStepContext | null };
  practitioner?: boolean;
}) {
  const onStep = context.scope.kind === "step";
  const guessScreen = onStep && isGuess(context.step);
  const teachingScreen = onStep && !guessScreen && context.step?.answerable === false;

  return {
    general: !practitioner,
    guessScreen,
    practitioner,
    questionScreen: !guessScreen && !teachingScreen,
    teachingScreen,
    unansweredStep: onStep && !guessScreen && !teachingScreen,
  };
}
