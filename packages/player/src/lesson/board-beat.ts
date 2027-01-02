"use client";

import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { createContext, use, useEffect, useEffectEvent, useRef } from "react";
import { getDrawnPlay, isDrawnBoard } from "./_utils/drawn-steps";
import { isHeardStep } from "./heard/heard-step";

/**
 * How far a class has gone on a screen its teacher shows it. Nobody presses anything there, so each beat
 * does what a learner's own finger would. Null everywhere else.
 */
export const BoardBeatContext = createContext<number | null>(null);

/** Whether the screen is one a class looks at, which has no button of its own. */
export function useIsOnBoard(): boolean {
  return use(BoardBeatContext) !== null;
}

/** Plays what a beat stands for as it comes, or at once on a board that opens after it. */
export function useBoardBeat(onBeat: (beat: number) => void): void {
  const beat = use(BoardBeatContext);
  const play = useEffectEvent(onBeat);

  useEffect(() => {
    if (beat) {
      play(beat);
    }
  }, [beat]);
}

/**
 * The screen's own button, pressed as the first beat comes: at once, or when what it needs is loaded. True on a
 * board, where the button isn't drawn.
 */
export function useBoardPress({
  disabled,
  onPress,
}: {
  disabled: boolean;
  onPress: () => void;
}): boolean {
  const beat = use(BoardBeatContext);
  const isDue = Boolean(beat) && !disabled;
  const wasPressed = useRef(false);

  const press = useEffectEvent(() => {
    if (!wasPressed.current) {
      wasPressed.current = true;
      onPress();
    }
  });

  useEffect(() => {
    if (isDue) {
      press();
    }
  }, [isDue]);

  return beat !== null;
}

/** What there is to show on a screen before a class goes on: a case, a try, or each thing to put in its place. */
export function countBeats(step: PlayableLibraryStep | undefined): number {
  if (isDrawnBoard(step)) {
    return step.content.fields.items.length;
  }

  return getDrawnPlay(step) || (step?.kind === "check" && isHeardStep(step)) ? 1 : 0;
}

/** What the next beat does, in the lesson's own words when it has some. */
export function getBeatName(step: PlayableLibraryStep | undefined): string | null {
  const drawn = getDrawnPlay(step);
  return drawn && "press" in drawn ? drawn.press : null;
}
