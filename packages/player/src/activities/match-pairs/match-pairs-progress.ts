import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { MAX_MATCH_MISSES } from "@zoonk/core/sessions/answer-limits";
import { type MatchTry } from "@zoonk/learn/_components/use-match-board";
import { type MatchCard } from "./match-pairs-columns";

type Columns = { left: readonly MatchCard[]; right: readonly MatchCard[] };

/** A first-try assignment cannot distinguish a single slip from guessing through the same card. */
export function matchAnswer(
  { left, right }: Columns,
  misses: readonly MatchTry[],
): Extract<ActivityAnswer, { kind: "assignment" | "links" }> {
  if (misses.length === 0) {
    return { kind: "assignment", pairs: Object.fromEntries(left.map(({ id }) => [id, id])) };
  }

  const tried = misses
    .slice(0, MAX_MATCH_MISSES)
    .map((miss) => ({ from: left[miss.left]?.id ?? "", to: right[miss.right]?.id ?? "" }));

  return { kind: "links", links: [...tried, ...left.map(({ id }) => ({ from: id, to: id }))] };
}

/**
 * The finished board an answer stands for, and each left card's first wrong try. A first try at a
 * card the activity no longer has, from before its unpaired cards were removed, can't be named.
 */
export function boardFromAnswer(
  { left, right }: Columns,
  answer: ActivityAnswer | null,
): { misses: MatchTry[]; pairs: number[] } | undefined {
  if (answer?.kind === "links") {
    const misses = answer.links.flatMap(({ from, to }) => {
      const leftIndex = left.findIndex(({ id }) => id === from);
      const rightIndex = right.findIndex(({ id }) => id === to);

      return from !== to && leftIndex !== -1 && rightIndex !== -1
        ? [{ left: leftIndex, right: rightIndex }]
        : [];
    });

    return { misses, pairs: left.map((card) => right.findIndex(({ id }) => id === card.id)) };
  }

  if (answer?.kind !== "assignment") {
    return undefined;
  }

  const placeOf = (id: string | undefined) => right.findIndex((card) => card.id === id);

  return {
    misses: left.flatMap((card, index) => {
      const tried = placeOf(answer.pairs[card.id]);
      return tried >= 0 && right[tried]?.id !== card.id ? [{ left: index, right: tried }] : [];
    }),
    pairs: left.map((card) => placeOf(card.id)),
  };
}
