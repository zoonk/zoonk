import { type GradedAnswer } from "../learner/answer-rating";
import { type PlayedSet } from "../library/instruments/play-contract";

type PlayedPart = PlayedSet["parts"][number];

/** The listener misses about one right sound in ten, so a part heard this well was played whole. */
const HEARD_WHOLE = 0.9;
const HEARD_ENOUGH = 0.5;

/** The share that counts as heard: nothing was, in a set nobody listened to. */
export function getHeard({
  listened,
  part,
}: {
  listened: boolean;
  part: Pick<PlayedPart, "heard">;
}): number {
  return listened ? part.heard : 0;
}

export function isPlayedClean({
  listened,
  part,
}: {
  listened: boolean;
  part: Pick<PlayedPart, "heard" | "helped" | "switched">;
}): boolean {
  return getHeard({ listened, part }) >= HEARD_WHOLE && part.helped === 0 && !part.switched;
}

/**
 * When a skill's parts bring it back: under half heard, or in Play along, it returns soonest. Only
 * the schedule reads this, so a part that went unheard is never a miss.
 */
export function gradePlayedParts({
  listened,
  parts,
}: Pick<PlayedSet, "listened"> & { parts: readonly PlayedPart[] }): Omit<
  GradedAnswer,
  "durationMs"
> {
  const heard =
    parts.reduce((sum, part) => sum + getHeard({ listened, part }), 0) / Math.max(1, parts.length);

  return {
    isCorrect: heard >= HEARD_ENOUGH,
    score: heard >= HEARD_WHOLE ? 1 : heard,
    usedHint: parts.some((part) => part.helped > 0 || part.switched),
  };
}
