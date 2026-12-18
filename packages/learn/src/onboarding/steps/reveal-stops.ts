import { type RevealedPlan } from "../onboarding-actions";

function blockKey(next: RevealedPlan["next"]): string | undefined {
  return next?.status === "study" ? next.block.stops[0]?.key : undefined;
}

/**
 * The stops the reveal showed first, with each one's latest state: a block that gains stops while
 * the learner looks keeps the ones they saw, so nothing moves under them. Start follows the latest
 * next stop, so a lesson finished elsewhere meanwhile is never the one it opens; with none of the
 * shown stops left to start, the reveal continues to Today.
 */
export function keepShownStops(
  shown: RevealedPlan["next"],
  read: RevealedPlan["next"],
): RevealedPlan["next"] {
  if (shown?.status !== "study") {
    return read;
  }

  if (read?.status !== "study" || blockKey(read) !== blockKey(shown)) {
    return shown;
  }

  const latest = new Map(read.block.stops.map((stop) => [stop.key, stop]));

  return {
    ...shown,
    block: { ...shown.block, stops: shown.block.stops.map((stop) => latest.get(stop.key) ?? stop) },
    nextKey: read.nextKey,
  };
}
