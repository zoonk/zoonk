import { type LessonPlace } from "./lesson-place-contract";

type Decision = LessonPlace["cases"][number];

function extendsPath(before: Decision, after: Decision): boolean {
  return before.choices.every(
    (choice, index) =>
      choice.beat === after.choices[index]?.beat && choice.move === after.choices[index]?.move,
  );
}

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

/** Earlier writes can arrive last. Keep the furthest screen, but never splice two paths through a case. */
export function mergeLessonPlaces({
  stepIds,
  places,
}: {
  stepIds: readonly string[];
  places: readonly LessonPlace[];
}): LessonPlace | undefined {
  const ids = new Set(stepIds);
  const known = places.filter((place) => ids.has(place.stepId));
  const reached = new Set(known.map((place) => place.stepId));
  const stepId = stepIds.findLast((id) => reached.has(id));

  if (!stepId) {
    return;
  }

  return {
    atMap: known.some((place) => place.atMap),
    cases: byStep(
      known.flatMap((place) => place.cases),
      ids,
      extendsPath,
    ),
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
