import { type Step } from "@zoonk/db";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { mergeLessonPlaces } from "../lesson-place";
import { type LessonPlace } from "../lesson-place-contract";
import { canComeBack, isAnswerableStep } from "../lesson-run";

type Screen = Pick<Step, "id" | "kind" | "content"> & { targetLanguage: string | null };

function fitsGuess(step: Screen | undefined, optionId: string | null) {
  const hook = step?.kind === "hook" && safeParseStepContent("hook", step.content).data;

  return (
    hook &&
    hook.variant === "guess" &&
    (optionId === null || hook.options.some((option) => option.id === optionId))
  );
}

/** What an explanation has the learner play before it lets them go on. */
const PLAYED_KINDS = new Set(["tool", "try", "watch"]);

function fitsExample(step: Screen | undefined, shown: number) {
  if (step?.kind === "explanation") {
    const drawn = safeParseStepContent("explanation", step.content).data?.drawn;
    return shown === 1 && drawn !== undefined && PLAYED_KINDS.has(drawn.kind);
  }

  const example =
    step?.kind === "workedExample" && safeParseStepContent("workedExample", step.content).data;

  return example && shown <= example.steps.length;
}

function fitsView(place: Pick<LessonPlace, "draft" | "view" | "round">, step: Screen | undefined) {
  if (!step || (place.round === 1 && !canComeBack(step))) {
    return false;
  }

  if (place.draft && (place.view !== "exercise" || place.draft.answer?.kind === "revealed")) {
    return false;
  }

  if (!place.view) {
    return true;
  }

  const activity = step.kind === "activity" && safeParseStepContent("activity", step.content).data;

  if (!activity) {
    return false;
  }

  // A drawn lesson's last question has no practice around it, and nothing brings it back.
  if (activity.template === "categorize" && activity.fields.drawn) {
    return place.view === "exercise" && place.round !== 1;
  }

  return Boolean(activity.practice && (place.round !== 1 || activity.check.kind !== "explore"));
}

function fitsLesson(place: LessonPlace, steps: Screen[]) {
  const screens = new Map(steps.map((step) => [step.id, step]));

  return (
    fitsView(place, screens.get(place.stepId)) &&
    (!place.retry ||
      fitsView({ ...place.retry, view: "exercise" }, screens.get(place.retry.stepId))) &&
    place.guesses.every((guess) => fitsGuess(screens.get(guess.stepId), guess.optionId)) &&
    place.examples.every(({ stepId, shown }) => fitsExample(screens.get(stepId), shown)) &&
    place.samples.every((id) => screens.get(id)?.kind === "typedAnswer") &&
    place.missing.every(({ stepId }) =>
      steps.some((step) => step.id === stepId && isAnswerableStep(step)),
    )
  );
}

/** Null when the place names a screen the lesson hasn't, or says nothing the saved ones don't. */
export function advanceLessonPlace({
  place,
  places,
  steps,
  targetLanguage,
}: {
  place: LessonPlace;
  places: readonly LessonPlace[];
  steps: Omit<Screen, "targetLanguage">[];
  targetLanguage: string | null;
}): LessonPlace | null {
  const screens = steps.map((step) => ({ ...step, targetLanguage }));

  if (!fitsLesson(place, screens)) {
    return null;
  }

  const stepIds = steps.map((step) => step.id);
  const previous = mergeLessonPlaces({ places, stepIds });
  const next = mergeLessonPlaces({ places: previous ? [previous, place] : [place], stepIds });
  return next && JSON.stringify(previous) !== JSON.stringify(next) ? next : null;
}
