"use client";

import { createContext, use, useMemo, useState } from "react";
import { PlayerInteractionContext } from "../player-context";
import { useTutorBuddy } from "../questions/tutor-buddy";
import { useLessonPlayer } from "./lesson-player-context";

type LessonInteraction = {
  /** Explain is open on this screen's checked answer, so Esc closes Explain and not the lesson. */
  explaining: boolean;
  isPaused: boolean;
  setExplaining: (explaining: boolean) => void;
  setPaused: (isPaused: boolean) => void;
};

const LessonInteractionContext = createContext<LessonInteraction | null>(null);

export function LessonInteractionProvider({ children }: { children: React.ReactNode }) {
  const buddy = useTutorBuddy();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { screen, state } = useLessonPlayer();
  const [explained, setExplained] = useState<string | null>(null);
  const isPaused = isSheetOpen || Boolean(buddy?.drawerOpen);
  const shown = `${state.position}:${screen.step?.id ?? ""}`;

  // Explain belongs to the screen it opened on: any way off that screen closes it for good.
  if (explained !== null && explained !== shown) {
    setExplained(null);
  }

  const interaction = useMemo(
    () => ({
      explaining: explained === shown,
      isPaused,
      setExplaining: (explaining: boolean) => setExplained(explaining ? shown : null),
      setPaused: setIsSheetOpen,
    }),
    [explained, isPaused, shown],
  );

  return (
    <LessonInteractionContext value={interaction}>
      <PlayerInteractionContext value={isPaused ? "paused" : "active"}>
        {children}
      </PlayerInteractionContext>
    </LessonInteractionContext>
  );
}

export function useLessonInteraction(): LessonInteraction {
  const interaction = use(LessonInteractionContext);

  if (!interaction) {
    throw new Error("useLessonInteraction must be used within a LessonInteractionProvider");
  }

  return interaction;
}
