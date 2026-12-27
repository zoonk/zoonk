import { useEffect, useEffectEvent, useState } from "react";
import { type SoundEvent } from "./sound-events";

const MS = 1000;
/** How long a note or a chord is left to ring before anything is said about it. */
export const RING_MS = 1000;

/** How long a sound lasts until its last note has rung. */
export function soundTime(events: readonly SoundEvent[]): number {
  return Math.max(0, ...events.map(({ at }) => at)) * MS + RING_MS;
}

/** The notes heard so far, so each lights as it sounds. `null` before the first play. */
export function useHeardNotes(events: readonly SoundEvent[]) {
  const [play, setPlay] = useState<{ count: number; round: number } | null>(null);
  const round = play?.round ?? 0;

  // A play goes to its end with the notes it started with.
  const follow = useEffectEvent((started: number) => {
    const timers = events.map(({ at }, index) =>
      setTimeout(() => setPlay({ count: index + 1, round: started }), at * MS),
    );

    timers.push(
      setTimeout(() => setPlay({ count: events.length + 1, round: started }), soundTime(events)),
    );

    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  });

  useEffect(() => (round === 0 ? undefined : follow(round)), [round]);

  return {
    count: Math.min(play?.count ?? 0, events.length),
    isDone: play !== null && play.count > events.length,
    isPlaying: play !== null && play.count <= events.length,
    start: () => setPlay({ count: 0, round: round + 1 }),
  };
}
