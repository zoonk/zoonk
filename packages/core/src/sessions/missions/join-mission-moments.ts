import { type MissionMomentView } from "../completion-contract";

/** Accepts chronological moments and keeps the latest one's missions. */
export function joinMissionMoments(
  moments: readonly (MissionMomentView | null)[],
): MissionMomentView | null {
  const kept = moments.filter((moment) => moment !== null);
  const last = kept.at(-1);

  if (!last) {
    return null;
  }

  return { ...last, completed: [...new Set(kept.flatMap((moment) => moment.completed))] };
}
