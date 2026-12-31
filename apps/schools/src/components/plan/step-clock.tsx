"use client";

import { useSyncExternalStore } from "react";

const SECOND_MS = 1000;
const MINUTE = 60;

function everySecond(onTick: () => void) {
  const timer = setInterval(onTick, SECOND_MS);
  return () => clearInterval(timer);
}

const readSecond = () => Math.floor(Date.now() / SECOND_MS);

/** The time a step has left. At its end it stays at 0:00: a class that needs longer takes it. */
export function StepClock({
  minutes,
  since,
}: {
  minutes: number;
  /** When the step came up, in seconds. */
  since: number;
}) {
  const now = useSyncExternalStore(everySecond, readSecond, () => since);
  const left = Math.max(0, minutes * MINUTE - (now - since));
  const seconds = String(left % MINUTE).padStart(2, "0");

  return (
    <span
      className="text-muted-foreground text-4xl font-semibold tracking-tight tabular-nums lg:text-5xl"
      role="timer"
    >
      {`${Math.floor(left / MINUTE)}:${seconds}`}
    </span>
  );
}
