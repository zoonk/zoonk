import { type Step, eq, foundRow, tables } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { stepsOfVersion } from "../library/lessons/lesson-versions";
import { safeParseStepContent } from "../library/steps/contract/step-contract";
import { getLearnerSession } from "../users/get-session";
import { findSittingVersion } from "./_utils/lesson-rows";
import { loadProgressRuns } from "./_utils/lesson-runs";
import { practiceAnswers } from "./_utils/practice-answers";
import { readPlaces } from "./_utils/saved-place";
import { mergeLessonPlaces } from "./lesson-place";
import {
  type LessonPlace,
  type LessonPlaceInput,
  lessonPlaceInputSchema,
} from "./lesson-place-contract";
import { canComeBack, isAnswerableStep } from "./lesson-run";

export type LessonPlaceOutcome = { status: "updated" | "ignored" | "unauthorized" | "notFound" };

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

export async function updateLessonPlace({
  input,
  lessonId,
}: {
  input: LessonPlaceInput;
  lessonId: string;
}): Promise<LessonPlaceOutcome> {
  const session = await getLearnerSession();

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
    const runs = await loadProgressRuns({
      client: tx,
      lessonId,
      organizationId: session.site?.organizationId,
      until: new Date(),
      userId,
    });

    const run = runs.find((row) => row.id === runId);

    if (!run) {
      return unchanged({ status: "notFound" });
    }

    const places = readPlaces(runs, run);

    // A background fix may have replaced the version the learner plays: the place names it, and a
    // save from another version (a tab left open on it) never overwrites the one the sitting plays.
    const [placed, played] = await Promise.all([
      tx.query.steps.findFirst({
        columns: { version: true },
        where: { id: place.stepId, lessonId, staged: false },
        with: { lesson: { columns: { targetLanguage: true } } },
      }),
      findSittingVersion({
        client: tx,
        completions: practiceAnswers(runs),
        lessonId,
        places,
        since: runs[0]?.startedAt ?? run.startedAt,
        userId,
      }),
    ]);

    if (!placed || (played !== null && placed.version !== played)) {
      return unchanged({ status: "ignored" });
    }

    const steps = await tx.query.steps.findMany({
      columns: { content: true, id: true, itemId: true, kind: true },
      orderBy: { position: "asc" },
      where: { lessonId, ...stepsOfVersion(placed.version) },
    });

    const { targetLanguage } = placed.lesson;

    if (
      !fitsLesson(
        place,
        steps.map((step) => ({ ...step, targetLanguage })),
      )
    ) {
      return unchanged({ status: "ignored" });
    }

    const stepIds = steps.map((step) => step.id);
    const previous = mergeLessonPlaces({ places, stepIds });
    const next = mergeLessonPlaces({ places: previous ? [previous, place] : [place], stepIds });

    if (!next || JSON.stringify(previous) === JSON.stringify(next)) {
      return unchanged({ status: "ignored" });
    }

    foundRow(
      await tx
        .update(tables.learningEvents)
        .set({ place: next })
        .where(eq(tables.learningEvents.id, run.id))
        .returning({ id: tables.learningEvents.id }),
    );

    return { status: "updated" };
  });

  if (outcome.status === "updated") {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return outcome;
}
