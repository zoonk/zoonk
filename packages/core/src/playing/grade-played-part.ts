import { type GradedAnswer } from "../learner/answer-rating";
import { type PlayedSet } from "../library/instruments/play-contract";

type Played = { listened: boolean; part: Pick<PlayedSet["parts"][number], "marks"> };

/** The listener misses about one right sound in ten, so a part heard this well was played whole. */
const HEARD_WHOLE = 0.9;
const HEARD_ENOUGH = 0.5;

/** The share of a part's sounds that was heard: none, in a set nobody listened to. */
export function getHeard({ listened, part }: Played): number {
  const sounds = part.marks.filter((mark) => mark !== "rest");

  return listened && sounds.length > 0
    ? sounds.filter((mark) => mark === "heard").length / sounds.length
    : 0;
}

/** Help got through a step, or Play along took over from the ear. */
function hadHelp({ listened, part: { marks } }: Played): boolean {
  return marks.includes("helped") || (listened && marks.includes("along"));
}

export function isPlayedClean(played: Played): boolean {
  return getHeard(played) >= HEARD_WHOLE && !hadHelp(played);
}

/**
 * When a skill's parts bring it back: under half heard, or in Play along, it returns soonest. Only
 * the schedule reads this, so a part that went unheard is never a miss.
 */
export function gradePlayedParts({
  listened,
  parts,
}: Pick<PlayedSet, "listened"> & { parts: readonly Played["part"][] }): Omit<
  GradedAnswer,
  "durationMs"
> {
  const heard =
    parts.reduce((sum, part) => sum + getHeard({ listened, part }), 0) / Math.max(1, parts.length);

  return {
    isCorrect: heard >= HEARD_ENOUGH,
    score: heard >= HEARD_WHOLE ? 1 : heard,
    usedHint: parts.some((part) => hadHelp({ listened, part })),
  };
}
