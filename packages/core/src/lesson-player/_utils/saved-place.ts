import { type LearningEvent } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { mergeLessonPlaces } from "../lesson-place";
import { type LessonPlace, lessonPlaceSchema } from "../lesson-place-contract";

type Sitting = Pick<LearningEvent, "contentIds" | "place">;

export function readPlaces(runs: readonly Sitting[], current = runs.at(-1)): LessonPlace[] {
  if (!current) {
    return [];
  }

  const redo = getString(current.contentIds, "askedRedoBlockId");

  return runs
    .filter((run) => getString(run.contentIds, "askedRedoBlockId") === redo)
    .flatMap((run) => (run.place ? (lessonPlaceSchema.safeParse(run.place).data ?? []) : []));
}

export function savedPlace({
  places,
  steps,
}: {
  places: readonly LessonPlace[];
  steps: readonly { id: string }[];
}): { place?: LessonPlace } {
  const place = mergeLessonPlaces({ places, stepIds: steps.map((step) => step.id) });
  return place ? { place } : {};
}
