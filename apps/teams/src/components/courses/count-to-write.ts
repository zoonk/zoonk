import { type SeenEdition } from "./seen-training";

/** How many lessons “Try again” writes. Undefined when nobody knows yet, since they aren't named. */
export function countToWrite({
  lessons,
  naming,
  waitingToWrite,
}: Pick<SeenEdition, "lessons" | "naming" | "waitingToWrite">): number | undefined {
  return naming === "failed"
    ? undefined
    : lessons.filter(({ writing }) => writing === "failed").length + waitingToWrite;
}
