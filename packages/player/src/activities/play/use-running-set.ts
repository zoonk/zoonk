"use client";

import { safeAsync } from "@zoonk/utils/error";
import { holdReload } from "@zoonk/utils/release";
import { useEffect, useEffectEvent } from "react";
import { type PlaySnapshot } from "./play-context";
import { type PlaySession } from "./play-session";

const TICK_MS = 40;

const RUNNING = new Set<PlaySnapshot["stage"]>(["humming", "playing", "tuning"]);

export function isRunningStage(stage: PlaySnapshot["stage"]): boolean {
  return RUNNING.has(stage);
}

async function keepScreenOn(): Promise<WakeLockSentinel | null> {
  const { data } = await safeAsync(() => navigator.wakeLock.request("screen"));
  return data ?? null;
}

/** While the set runs: its clock, and the screen kept on, since a locked phone closes the microphone. */
export function useRunningSet({
  onHide,
  session,
  stage,
}: {
  onHide: () => void;
  session: PlaySession;
  stage: PlaySnapshot["stage"];
}): boolean {
  const isRunning = isRunningStage(stage);
  const hide = useEffectEvent(onHide);

  useEffect(() => {
    if (!isRunning) {
      return;
    }

    const watch = () => {
      if (document.visibilityState === "hidden") {
        hide();
      }
    };

    const timer = setInterval(() => session.tick(), TICK_MS);
    const screen = keepScreenOn();
    const release = holdReload();
    document.addEventListener("visibilitychange", watch);
    watch();

    return () => {
      clearInterval(timer);
      release();
      void screen.then((lock) => lock?.release());
      document.removeEventListener("visibilitychange", watch);
    };
  }, [isRunning, session]);

  return isRunning;
}
