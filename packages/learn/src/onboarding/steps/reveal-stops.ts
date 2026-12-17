import { type RevealedPlan } from "../onboarding-actions";

/**
 * The stops the reveal showed first, with each one's latest state: a set that gains stops while the
 * learner looks keeps the ones they saw, so nothing moves under them. Start follows the latest next
 * stop, so a lesson finished elsewhere meanwhile is never the one it opens; with none of the shown
 * stops left to start, the reveal continues to Today.
 */
export function keepShownStops(
  shown: RevealedPlan["next"],
  read: RevealedPlan["next"],
): RevealedPlan["next"] {
  if (shown?.status !== "set") {
    return read;
  }

  if (read?.status !== "set" || read.set.id !== shown.set.id) {
    return shown;
  }

  const latest = new Map(read.set.stops.map((stop) => [stop.key, stop]));

  return {
    ...shown,
    nextKey: read.nextKey,
    set: { ...shown.set, stops: shown.set.stops.map((stop) => latest.get(stop.key) ?? stop) },
  };
}
