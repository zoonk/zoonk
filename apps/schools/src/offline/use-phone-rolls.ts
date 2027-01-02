"use client";

import { useSyncExternalStore } from "react";
import {
  NO_ROLLS,
  type SettledRoll,
  type WaitingRoll,
  getPhoneRolls,
  isSameRoll,
  subscribeToPhoneRolls,
} from "./waiting-rolls";

/** What this phone still has to send and what it just sent. Nothing in the page the server draws. */
export function usePhoneRolls() {
  return useSyncExternalStore(subscribeToPhoneRolls, getPhoneRolls, () => NO_ROLLS);
}

type RollPlace = { classId: string; day: string; slot: number };

/** How many are here by this phone, sent or not. Null when it took nothing of that class since it opened. */
export function findTaken(
  { settled, waiting }: ReturnType<typeof getPhoneRolls>,
  place: RollPlace,
): { here: number; of: number } | null {
  const taken =
    waiting.find(({ input }) => isSameRoll(input, place)) ??
    settled.find((one) => isSameRoll(one, place));

  return taken ? { here: taken.here, of: taken.of } : null;
}

export function usePhoneTaken(place: RollPlace) {
  return findTaken(usePhoneRolls(), place);
}

/** This phone's own word on one class, when it's newer than what the page was drawn with. */
export function usePhoneRoll({
  classId,
  day,
  revision,
  slot,
}: {
  classId: string;
  day: string;
  /** What the page was drawn with. */
  revision: number;
  slot: number | null;
}): { settled: SettledRoll | null; waiting: WaitingRoll | null } {
  const { settled, waiting } = usePhoneRolls();

  if (slot === null) {
    return { settled: null, waiting: null };
  }

  const place = { classId, day, slot };

  return {
    settled: settled.find((roll) => isSameRoll(roll, place) && roll.revision > revision) ?? null,
    waiting: waiting.find(({ input }) => isSameRoll(input, place)) ?? null,
  };
}
