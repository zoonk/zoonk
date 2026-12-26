"use client";

import { type TrackedCard, trackCards } from "@zoonk/paper-scan/track-cards";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type CardsReading } from "./cards.worker";
import { readFrames } from "./read-frames";

export type SteadyCard = { choice: number; number: number };

const SIDES = ["A", "B", "C", "D"] as const;
/** How many ways up a card can be held. */
export const CARD_SIDES = SIDES.length;

/**
 * Reads the room's cards while `isOn`. `onSteady` gets the cards whose answer held still, and what's in sight
 * now is drawn over the camera. A new `round` forgets every card, so an arm still up from the last question
 * has to be read again.
 */
export function useCardReader({
  isOn,
  onSteady,
  round,
  videoRef,
}: {
  isOn: boolean;
  onSteady: (cards: SteadyCard[]) => void;
  round: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}): CardsReading | null {
  const [seen, setSeen] = useState<CardsReading | null>(null);
  const tracked = useRef<{ cards: TrackedCard[]; round: string }>({ cards: [], round });

  const onReading = useEffectEvent((reading: CardsReading, at: number) => {
    const before = tracked.current.round === round ? tracked.current.cards : [];
    tracked.current = { cards: trackCards({ at, cards: reading.cards, tracked: before }), round };
    setSeen(reading);

    onSteady(
      tracked.current.cards.flatMap(({ answer, number }) =>
        answer ? [{ choice: SIDES.indexOf(answer), number }] : [],
      ),
    );
  });

  useEffect(() => {
    const video = videoRef.current;

    if (!isOn || !video) {
      return;
    }

    const stopping = new AbortController();
    const worker = new Worker(new URL("cards.worker.ts", import.meta.url), { type: "module" });

    void readFrames<CardsReading>({ onReading, signal: stopping.signal, video, worker });

    return () => {
      stopping.abort();
      worker.terminate();
      setSeen(null);
    };
  }, [isOn, videoRef]);

  return seen;
}
