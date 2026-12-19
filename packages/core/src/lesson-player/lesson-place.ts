import { type LessonPlace } from "./lesson-place-contract";

function byStep<T extends { stepId: string }>(
  marks: readonly T[],
  ids: ReadonlySet<string>,
  advances?: (before: T, after: T) => boolean,
): T[] {
  const kept = new Map<string, T>();

  for (const mark of marks) {
    const prior = kept.get(mark.stepId);

    if (ids.has(mark.stepId) && (!prior || advances?.(prior, mark))) {
      kept.set(mark.stepId, mark);
    }
  }

  return [...kept.values()];
}

/** Earlier writes can arrive last. Keep the furthest screen. */
export function mergeLessonPlaces({
  stepIds,
  places,
}: {
  stepIds: readonly string[];
  places: readonly LessonPlace[];
}): LessonPlace | undefined {
  const ids = new Set(stepIds);
  const known = places.filter((place) => ids.has(place.stepId));
  const round = Math.max(0, ...known.map((place) => place.round ?? 0));
  const current = known.filter((place) => (place.round ?? 0) === round);
  const reached = new Set(current.map((place) => place.stepId));
  const stepId = stepIds.findLast((id) => reached.has(id));

  if (!stepId) {
    return;
  }

  const retry = known
    .flatMap((place) => (place.retry && ids.has(place.retry.stepId) ? [place.retry] : []))
    .toSorted((a, b) => b.revision - a.revision)[0];

  const views = ["bridge", "exercise", "debrief"];

  const here = current.filter((place) => place.stepId === stepId);

  const view = here
    .flatMap((place) => place.view ?? [])
    .toSorted((a, b) => views.indexOf(b) - views.indexOf(a))[0];

  const draft =
    view === "exercise"
      ? here
          .flatMap((place) => (place.view === "exercise" && place.draft ? [place.draft] : []))
          .toSorted((a, b) => b.revision - a.revision)[0]
      : undefined;

  return {
    ...(draft && { draft }),
    ...(retry && { retry }),
    ...((round || view) && { round }),
    ...(view && { view }),
    atMap: known.some((place) => place.atMap),
    examples: byStep(
      known.flatMap((place) => place.examples),
      ids,
      (before, after) => after.shown > before.shown,
    ),
    guesses: byStep(
      known.flatMap((place) => place.guesses),
      ids,
    ),
    missing: byStep(
      known.flatMap((place) => place.missing),
      ids,
    ),
    samples: [...new Set(known.flatMap((place) => place.samples).filter((id) => ids.has(id)))],
    stepId,
  };
}
