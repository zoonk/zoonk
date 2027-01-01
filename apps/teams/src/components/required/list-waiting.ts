import { type Requirement } from "./part-words";

/** Whose certificate waits to be signed on paper. */
export function listWaiting({ missing }: Requirement) {
  return missing.flatMap(({ id, left, name, workId }) =>
    left === "sheet" && workId ? [{ id, name, workId }] : [],
  );
}
