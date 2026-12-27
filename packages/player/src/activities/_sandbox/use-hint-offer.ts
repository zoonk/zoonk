import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useEffect, useRef, useState } from "react";
import { HINT_OFFER, type RunProgress, nextProgress } from "../_utils/run-progress";

const WAIT = HINT_OFFER.seconds * MS_PER_SECOND;

export function useHintOffer({
  enabled,
  isRunning,
  distance = Infinity,
  initialDistance = Infinity,
}: {
  enabled: boolean;
  isRunning: boolean;
  distance?: number;
  initialDistance?: number;
}) {
  const [offered, setOffered] = useState(false);
  const progress = useRef<RunProgress>({ error: false, matches: [], stalled: 0 });
  const remaining = useRef(WAIT);
  const best = useRef(initialDistance);

  useEffect(() => {
    if (distance < best.current) {
      best.current = distance;
      remaining.current = WAIT;
    }

    if (!enabled || isRunning || offered) {
      return;
    }

    const clock: { started?: number; timer?: ReturnType<typeof setTimeout> } = {};

    function pause() {
      clearTimeout(clock.timer);

      if (clock.started !== undefined) {
        remaining.current -= performance.now() - clock.started;
        clock.started = undefined;
      }
    }

    function resume() {
      pause();

      if (!document.hidden) {
        clock.started = performance.now();
        clock.timer = setTimeout(() => setOffered(true), remaining.current);
      }
    }

    resume();
    document.addEventListener("visibilitychange", resume);

    return () => {
      pause();
      document.removeEventListener("visibilitychange", resume);
    };
  }, [enabled, isRunning, offered, distance]);

  function finish(run: Omit<RunProgress, "stalled">) {
    progress.current = nextProgress({ ...run, previous: progress.current });

    if (progress.current.stalled === 0) {
      remaining.current = WAIT;
    } else if (progress.current.stalled >= HINT_OFFER.runs) {
      setOffered(true);
    }
  }

  return { finish, offered: enabled && offered };
}
