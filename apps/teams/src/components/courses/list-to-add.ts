import { type Point } from "./place-link";

/** What one press adds: everything open, less what's about something else than the course. */
export function listToAdd(points: readonly Point[]): Point[] {
  return points.filter(({ isAside, state }) => state === "open" && !isAside);
}
