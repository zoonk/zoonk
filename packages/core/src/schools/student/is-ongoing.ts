import { type MyWork } from "./list-my-work";

/** Whether they can do it now. A test closes, and anything else can still be handed in after its day. */
export function isOngoing({
  given: { dueAt, isDone, kind, onScreen, opensAt },
  now,
}: {
  given: MyWork["work"][number];
  now: string;
}): boolean {
  return (
    !isDone &&
    (opensAt ?? "") <= now &&
    (kind !== "test" || (onScreen && (dueAt === null || dueAt > now)))
  );
}
