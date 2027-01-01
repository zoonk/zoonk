import { type SeenTraining } from "./seen-training";

export function canChange({ editions: [first], isOwn, state }: SeenTraining): boolean {
  return (
    isOwn &&
    state !== "retired" &&
    (first?.lessons ?? []).some(({ writing }) => writing === "written")
  );
}
