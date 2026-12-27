import { useEffect, useEffectEvent, useState } from "react";
import { useLessonPlayer } from "../../lesson/lesson-player-context";

/**
 * For a tool whose press makes something happen first, such as a chord sounding: `start` lets it
 * happen for `ms`, and then the answer the tool holds is checked.
 */
export function useTimedCheck(ms: number): { isRunning: boolean; start: () => void } {
  const { actions } = useLessonPlayer();
  const check = useEffectEvent(actions.check);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const timer = setTimeout(() => {
      setIsRunning(false);
      check();
    }, ms);

    return () => clearTimeout(timer);
  }, [isRunning, ms]);

  return { isRunning, start: () => setIsRunning(true) };
}
