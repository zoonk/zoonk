import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";

type Carried = { sorted: Sorted | null; trainingId: string };

/**
 * What somebody's sentence turned out to be, for the page its course opens on: a language or a conversation is
 * something we have already, and a loaded page finds only what its words say.
 */
const carried: { fit: Carried | null } = { fit: null };

export function carryFit(fit: Carried): void {
  carried.fit = fit;
}

export function readCarriedFit(trainingId: string): Sorted | null {
  return carried.fit?.trainingId === trainingId ? carried.fit.sorted : null;
}
