import "server-only";
import { type Step } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { walkChallenge } from "../library/challenges/challenge-graph";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { safeParseStepContent } from "../library/steps/contract/step-contract";
import { withLearnerVersionRows } from "../library/variants/learner-versions";
import { getSession } from "../users/get-session";
import { loadProgressRuns } from "./_utils/lesson-runs";
import { readPlaces } from "./_utils/saved-place";
import { mergeLessonPlaces } from "./lesson-place";
import {
  type LessonPlace,
  type LessonPlaceInput,
  lessonPlaceInputSchema,
} from "./lesson-place-contract";
import { isAnswerableStep } from "./lesson-run";

export type LessonPlaceOutcome = { status: "updated" | "ignored" | "unauthorized" | "notFound" };

type Screen = Pick<Step, "id" | "kind" | "content">;

function fitsGuess(step: Screen | undefined, optionId: string | null) {
  const hook = step?.kind === "hook" && safeParseStepContent("hook", step.content).data;

  return (
    hook &&
    hook.variant === "guess" &&
    (optionId === null || hook.options.some((option) => option.id === optionId))
  );
}

function fitsPath(step: Screen | undefined, choices: string[]) {
  const challenge =
    step?.kind === "challenge" && safeParseStepContent("challenge", step.content).data;

  return challenge && walkChallenge(challenge, choices).status !== "invalid";
}

function fitsExample(step: Screen | undefined, shown: number) {
  const example =
    step?.kind === "workedExample" && safeParseStepContent("workedExample", step.content).data;

  return example && shown <= example.steps.length;
}

function fitsLesson(place: LessonPlace, steps: Screen[]) {
  const screens = new Map(steps.map((step) => [step.id, step]));

  return (
    screens.has(place.stepId) &&
    place.guesses.every((guess) => fitsGuess(screens.get(guess.stepId), guess.optionId)) &&
    place.challenges.every((path) => fitsPath(screens.get(path.stepId), path.choiceIds)) &&
    place.examples.every(({ stepId, shown }) => fitsExample(screens.get(stepId), shown)) &&
    place.samples.every((id) => screens.get(id)?.kind === "typedAnswer") &&
    place.missing.every(({ stepId }) =>
      steps.some((step) => step.id === stepId && isAnswerableStep(step)),
    )
  );
}

export async function updateLessonPlace({
  input,
  lessonId,
}: {
  input: LessonPlaceInput;
  lessonId: string;
}): Promise<LessonPlaceOutcome> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const parsed = lessonPlaceInputSchema.safeParse(input);

  if (!isUuid(lessonId) || !parsed.success) {
    return { status: "notFound" };
  }

  const { runId, place } = parsed.data;
  const userId = session.user.id;

  const outcome = await writeLearnerChange<LessonPlaceOutcome>({ userId }, async (tx) => {
    const runs = await loadProgressRuns({ client: tx, lessonId, until: new Date(), userId });
    const run = runs.find((row) => row.id === runId);

    if (!run) {
      return unchanged({ status: "notFound" });
    }

    const rows = await tx.step.findMany({
      orderBy: { position: "asc" },
      select: { content: true, id: true, itemId: true, kind: true },
      where: { lessonId, ...CURRENT_STEPS },
    });

    const steps = await withLearnerVersionRows({ client: tx, lessonId, rows, userId });

    if (!fitsLesson(place, steps)) {
      return unchanged({ status: "ignored" });
    }

    const stepIds = steps.map((step) => step.id);
    const previous = mergeLessonPlaces({ places: readPlaces(runs, run), stepIds });
    const next = mergeLessonPlaces({ places: previous ? [previous, place] : [place], stepIds });

    if (!next || JSON.stringify(previous) === JSON.stringify(next)) {
      return unchanged({ status: "ignored" });
    }

    await tx.learningEvent.update({ data: { place: next }, where: { id: run.id } });
    return { status: "updated" };
  });

  if (outcome.status === "updated") {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return outcome;
}
