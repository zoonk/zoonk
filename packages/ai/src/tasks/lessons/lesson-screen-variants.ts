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

export type ScreenSuggestion = "deeper" | "example" | "simpler";

type ScreenVariantContext = {
  call?: { kind: string; targetLanguage: string; targetRegion: string | null };
  scope: { kind: string };
  step?: LessonQuestionStepContext | null;
};

/** A call's rules are a role-play's, a speaking mock's or an exam task's. */
function getCallVariants(call: ScreenVariantContext["call"]) {
  return {
    examTask: call?.kind === "examSpeaking",
    rolePlay: call?.kind === "practice" || call?.kind === "checkpoint",
    speakingMock: call?.kind === "speakingMock",
  };
}

export function getLessonScreenVariants({
  context,
  practitioner = false,
  search = false,
  suggestion,
}: {
  context: ScreenVariantContext;
  practitioner?: boolean;
  /** The tutor can search the web before it answers. */
  search?: boolean;
  suggestion?: ScreenSuggestion | null;
}) {
  const onStep = context.scope.kind === "step";
  const guessScreen = onStep && isGuess(context.step);
  const teachingScreen = onStep && !guessScreen && context.step?.answerable === false;

  return {
    general: !practitioner,
    guessScreen,
    practitioner,
    questionScreen: !guessScreen && !teachingScreen,
    search,
    simplerTap: suggestion === "simpler",
    teachingScreen,
    unansweredStep: onStep && !guessScreen && !teachingScreen,
    ...getCallVariants(context.call),
  };
}

/** The language a call practiced, so its rules name it beside the learner's. */
export function getScreenPromptLanguages(context: ScreenVariantContext | undefined) {
  return context?.call
    ? { targetLanguage: context.call.targetLanguage, targetRegion: context.call.targetRegion }
    : {};
}
