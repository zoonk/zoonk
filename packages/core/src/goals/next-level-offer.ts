import "server-only";
import { type Goal } from "@zoonk/db";
import { type PathItem } from "../plans/path/path-items";
import { type NextLevelOffer } from "../sets/set-contract";

/** Where a goal goes on once it's finished; null until then. The caller authorized the goal. */
export function getNextLevelOffer(_input: {
  goal: Goal;
  items: readonly PathItem[];
  phaseChallengesRequired: boolean;
}): Promise<NextLevelOffer | null> {
  return Promise.resolve(null);
}
