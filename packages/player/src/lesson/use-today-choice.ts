"use client";

import { createContext, use, useCallback, useSyncExternalStore } from "react";
import { keep, readKept, subscribeToKept } from "../_utils/kept-on-device";

export const CANT_LISTEN_TODAY = "zoonk:cant-listen-on";

export const CANT_TALK_TODAY = "zoonk:cant-talk-on";

export const CANT_WRITE_TODAY = "zoonk:cant-write-on";

export type KeptChoices = {
  keep: (key: string, value: string | null) => void;
  read: (key: string) => string | null;
  subscribe: (listener: () => void) => () => void;
};

const ON_DEVICE: KeptChoices = { keep, read: readKept, subscribe: subscribeToKept };

/** Where the day's choices are kept: on the device, for every lesson, unless a visit keeps its own. */
export const KeptChoicesContext = createContext(ON_DEVICE);

function getToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

export function isChosenToday(key: string, kept = ON_DEVICE): boolean {
  return kept.read(key) === getToday();
}

export function setChosenToday(key: string, chosen: boolean, kept = ON_DEVICE): void {
  kept.keep(key, chosen ? getToday() : null);
}

export function useTodayChoice(key: string) {
  const kept = use(KeptChoicesContext);

  const chosen = useSyncExternalStore(
    kept.subscribe,
    () => isChosenToday(key, kept),
    () => false,
  );

  const setChosen = useCallback((value: boolean) => setChosenToday(key, value, kept), [key, kept]);

  return [chosen, setChosen] as const;
}
