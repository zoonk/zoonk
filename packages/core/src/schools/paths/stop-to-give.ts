import { type FoundStop, type StopToGive } from "./path-contract";

/** An activity a teacher was shown, as it's given. */
export function toStopToGive(stop: FoundStop): StopToGive {
  return stop.kind === "lesson"
    ? { kind: "lesson", lessonId: stop.lessonId ?? "" }
    : { itemIds: stop.itemIds, kind: "practice", skillId: stop.skillId };
}
