"use client";

import { useEffect } from "react";

const EVERY_MS = 4000;
/** Two notes, as a desk phone does. */
const NOTES = [
  { at: 0, hertz: 880 },
  { at: 0.25, hertz: 660 },
  { at: 0.5, hertz: 880 },
  { at: 0.75, hertz: 660 },
] as const;

const NOTE_SECONDS = 0.2;
const VOLUME = 0.25;
/** A ramp can't reach zero, and nobody hears this. */
const SILENT = 0.001;

function ringOnce(context: AudioContext) {
  NOTES.forEach(({ at, hertz }) => {
    const [tone, volume] = [context.createOscillator(), context.createGain()];
    const from = context.currentTime + at;
    tone.frequency.value = hertz;
    volume.gain.setValueAtTime(VOLUME, from);
    volume.gain.exponentialRampToValueAtTime(SILENT, from + NOTE_SECONDS);
    tone.connect(volume).connect(context.destination);
    tone.start(from);
    tone.stop(from + NOTE_SECONDS);
  });
}

/** Rings like a phone while it's true. A browser that wants a press first rings from the next one on. */
export function useRing(isRinging: boolean) {
  useEffect(() => {
    if (!isRinging || typeof AudioContext === "undefined") {
      return;
    }

    const context = new AudioContext();
    const left = new AbortController();

    const ring = () => {
      if (context.state === "running") {
        ringOnce(context);
      }
    };

    const wake = () => void context.resume().then(ring);

    globalThis.addEventListener("pointerdown", wake, { once: true, signal: left.signal });
    ring();
    const timer = globalThis.setInterval(ring, EVERY_MS);

    return () => {
      left.abort();
      globalThis.clearInterval(timer);
      void context.close();
    };
  }, [isRinging]);
}
