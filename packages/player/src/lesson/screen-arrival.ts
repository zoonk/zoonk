"use client";

import { createContext, use, useMemo } from "react";
import { type ScreenTurn } from "../components/screen-turn";
import { useLessonPlayer } from "./lesson-player-context";
import { type PlayableLibraryStep } from "./lesson-player-types";

/**
 * How the shown screen came: `arrived` on the learner's Continue (never a reload, Back or a
 * revisit), and `continues` when it's the next turn of the conversation the last screen held.
 */
type ScreenArrival = { arrived: boolean; continues: boolean };

export const ScreenArrivalContext = createContext<ScreenArrival>({
  arrived: false,
  continues: false,
});

export function useScreenArrival(): ScreenArrival {
  return use(ScreenArrivalContext);
}

export function useArrivalOf({
  isShown,
  step,
  turn,
}: {
  isShown: boolean;
  step: PlayableLibraryStep;
  turn: ScreenTurn | null;
}): ScreenArrival {
  const { state } = useLessonPlayer();
  const { position, queue, steps } = state;
  const previousId = queue[position - 1] ?? "";
  const arrived = isShown && turn === "forward" && state.enteredByContinue && !state.reviewing;

  // Two missed turns can come back next to each other without following each other.
  const followsOn = queue.indexOf(previousId) === queue.indexOf(step.id) - 1;

  const continues =
    arrived && step.kind === "reply" && steps[previousId]?.kind === "reply" && followsOn;

  return useMemo(() => ({ arrived, continues }), [arrived, continues]);
}
