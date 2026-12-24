import { type SeenTraining } from "./course-draft";

/** What's written can be changed, and one of Zoonk's courses isn't theirs to change. */
export function canChange({ editions: [first], isOwn, state }: SeenTraining): boolean {
  return (
    isOwn &&
    state !== "retired" &&
    (first?.lessons ?? []).some(({ writing }) => writing === "written")
  );
}
