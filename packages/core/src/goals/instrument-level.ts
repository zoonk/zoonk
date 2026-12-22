import { type JsonObject } from "@zoonk/utils/json";
import { type OwnLevel } from "../learner/placement/placement-steps";

/** How many of the path's chapters a learner who says they already play knows. */
const KNOWN_CHAPTERS: Readonly<Record<OwnLevel, number>> = {
  advanced: 4,
  basic: 2,
  intermediate: 4,
  none: 0,
};

export function countKnownChapters(level: OwnLevel | null): number {
  return KNOWN_CHAPTERS[level ?? "none"];
}

/** No question can hear someone play, so no test places these goals: the level answer does. */
export const NO_PLACEMENT = { placementDeclined: true } satisfies JsonObject;
