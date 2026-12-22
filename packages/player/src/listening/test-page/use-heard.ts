"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { type Heard, type ListeningSession } from "./listening-session";

/** Runs on every piece of sound the microphone brings, about 50 times a second. */
export function useHeard(session: ListeningSession, onHeard: (heard: Heard) => void) {
  const hear = useEffectEvent(onHeard);
  useEffect(() => session.watch((heard) => hear(heard)), [session]);
}

const READING_SECONDS = 0.1;

/** What sounds now, often enough for a needle to look alive. */
export function useReading(session: ListeningSession): Heard | null {
  const [reading, setReading] = useState<Heard | null>(null);

  useHeard(session, (heard) => {
    if (!reading || heard.seconds - reading.seconds >= READING_SECONDS) {
      setReading(heard);
    }
  });

  return reading;
}
