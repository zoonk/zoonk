"use client";

import { useMemo } from "react";
import { type KeptChoices, KeptChoicesContext } from "../lesson/use-today-choice";

function createVisitChoices(): KeptChoices {
  const chosen = new Map<string, string>();
  const listeners = new Set<() => void>();

  return {
    keep: (key, value) => {
      if (value === null) {
        chosen.delete(key);
      } else {
        chosen.set(key, value);
      }

      for (const listener of listeners) {
        listener();
      }
    },
    read: (key) => chosen.get(key) ?? null,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Trying a lesson starts without the choices this device made for today and leaves none behind, so
 * the person's own lessons, and those of whoever shares the device, ask what they always did.
 */
export function VisitChoicesProvider({ children }: { children: React.ReactNode }) {
  const choices = useMemo(() => createVisitChoices(), []);
  return <KeptChoicesContext value={choices}>{children}</KeptChoicesContext>;
}
