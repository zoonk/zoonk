import { type Point } from "./place-link";

export function listToAdd(points: readonly Point[]): Point[] {
  return points.filter(({ isAside, state }) => state === "open" && !isAside);
}
