"use client";

import { type CardsReading } from "@/camera/cards.worker";
import { use } from "react";
import { SceneContext } from "./scene";

/** @lintignore Read by the app's own screen, whose reader this file replaces (`tsconfig.json`). */
export type SteadyCard = { choice: number; number: number };

/** @lintignore Read by the app's own screen. */
export const CARD_SIDES = 4;

/**
 * Stands in for the app's own reader (`tsconfig.json`): it already read the drawing.
 * @lintignore Read by the app's own screen.
 */
export function useCardReader(_reader: {
  isOn: boolean;
  onSteady: (cards: SteadyCard[]) => void;
  round: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}): CardsReading | null {
  return use(SceneContext).cards;
}
