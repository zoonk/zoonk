import { useEffect, useEffectEvent, useState } from "react";
import { useLessonPlayer } from "../../lesson/lesson-player-context";

/**
 * For a tool whose press makes something sound first, such as a chord: `start` takes the sound as it
 * starts, lets it ring for `ms`, and then the answer the tool holds is checked.
 */
export function useTimedCheck(ms: number): {
  isRunning: boolean;
  start: (sound: Promise<void>) => void;
} {
  const { actions } = useLessonPlayer();
  const check = useEffectEvent(actions.check);
  const [sounding, setSounding] = useState<Promise<void> | null>(null);

  useEffect(() => {
    if (!sounding) {
      return;
    }

    const ring: { isActive: boolean; timer?: ReturnType<typeof setTimeout> } = { isActive: true };

    void sounding.then(() => {
      if (ring.isActive) {
        ring.timer = setTimeout(() => {
          setSounding(null);
          check();
        }, ms);
      }
    });

    return () => {
      ring.isActive = false;
      clearTimeout(ring.timer);
    };
  }, [ms, sounding]);

  return { isRunning: sounding !== null, start: setSounding };
}
