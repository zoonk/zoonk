"use client";

import { type CardsReading } from "@/camera/cards.worker";
import { use } from "react";
import { SceneContext } from "./scene";

export type SteadyCard = { choice: number; number: number };

export const CARD_SIDES = 4;

/** Stands in for the app's own reader (`tsconfig.json`): it already read the drawing. */
export function useCardReader(_reader: {
  isOn: boolean;
  onSteady: (cards: SteadyCard[]) => void;
  round: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}): CardsReading | null {
  return use(SceneContext).cards;
}
