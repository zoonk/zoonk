"use client";

import { createContext, use, useMemo, useRef, useState } from "react";
import { PlayerInteractionContext } from "../player-context";
import { useTutorBuddy } from "../questions/tutor-buddy";
import { useLessonPlayer } from "./lesson-player-context";

/** A screen with screens of its own (a practice's turns) goes through them before the lesson moves. */
type OwnTurns = { back: () => boolean; forward: () => boolean };

type LessonInteraction = {
  /** The turns of the screen in view, when it has its own. */
  getOwnTurns: () => OwnTurns | null;
  /** Explain is open on this screen's checked answer. */
  explaining: boolean;
  isPaused: boolean;
  setExplaining: (explaining: boolean) => void;
  setOwnTurns: (turns: OwnTurns | null) => void;
  setPaused: (isPaused: boolean) => void;
};

const LessonInteractionContext = createContext<LessonInteraction | null>(null);

export function LessonInteractionProvider({ children }: { children: React.ReactNode }) {
  const buddy = useTutorBuddy();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { screen, state } = useLessonPlayer();
  const [explained, setExplained] = useState<string | null>(null);
  const ownTurns = useRef<OwnTurns | null>(null);
  const isPaused = isSheetOpen || Boolean(buddy?.drawerOpen);
  const shown = `${state.position}:${screen.step?.id ?? ""}`;

  // Explain belongs to the screen it opened on: any way off that screen closes it for good.
  if (explained !== null && explained !== shown) {
    setExplained(null);
  }

  const interaction = useMemo(
    () => ({
      explaining: explained === shown,
      getOwnTurns: () => ownTurns.current,
      isPaused,
      setExplaining: (explaining: boolean) => setExplained(explaining ? shown : null),
      setOwnTurns: (turns: OwnTurns | null) => {
        ownTurns.current = turns;
      },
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
