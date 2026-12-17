import { type RevealedPlan } from "../onboarding-actions";

/**
 * The stops the reveal showed first, with each one's latest state: a set that gains stops while the
 * learner looks keeps the ones they saw, so nothing moves under them.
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
    set: { ...shown.set, stops: shown.set.stops.map((stop) => latest.get(stop.key) ?? stop) },
  };
}
