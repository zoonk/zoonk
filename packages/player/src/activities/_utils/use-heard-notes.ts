import { useEffect, useEffectEvent, useState } from "react";
import { type SoundEvent } from "./sound-events";

const MS = 1000;
/** How long a note or a chord is left to ring before anything is said about it. */
const RING_MS = 1000;

/** How long a sound lasts until its last note has rung. */
export function soundTime(events: readonly SoundEvent[]): number {
  return Math.max(0, ...events.map(({ at }) => at)) * MS + RING_MS;
}

/**
 * The notes heard so far, so each lights as it sounds. `start` takes the sound as it starts: an
 * instrument still loading plays later than it was asked to.
 */
export function useHeardNotes(events: readonly SoundEvent[]) {
  const [count, setCount] = useState<number | null>(null);
  const [sounding, setSounding] = useState<Promise<void> | null>(null);

  // A play goes to its end with the notes it started with.
  const follow = useEffectEvent(() => {
    const timers = events.map(({ at }, index) => setTimeout(() => setCount(index + 1), at * MS));
    timers.push(setTimeout(() => setCount(events.length + 1), soundTime(events)));
    return timers;
  });

  useEffect(() => {
    if (!sounding) {
      return;
    }

    const play: { isActive: boolean; timers: ReturnType<typeof setTimeout>[] } = {
      isActive: true,
      timers: [],
    };

    void sounding.then(() => {
      if (play.isActive) {
        play.timers = follow();
      }
    });

    return () => {
      play.isActive = false;

      for (const timer of play.timers) {
        clearTimeout(timer);
      }
    };
  }, [sounding]);

  return {
    count: Math.min(count ?? 0, events.length),
    isDone: count !== null && count > events.length,
    isPlaying: count !== null && count <= events.length,
    start: (sound: Promise<void>) => {
      setCount(0);
      setSounding(sound);
    },
  };
}
