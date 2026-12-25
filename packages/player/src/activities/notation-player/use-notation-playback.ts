"use client";

import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type NoteTimingEvent, type TimingCallbacks, type TuneObject } from "abcjs";
import { useEffect, useRef, useState } from "react";
import { useInstrument } from "../_utils/use-instrument";
import { type Abcjs, tuneSound } from "./use-abc-notation";

const PLAYING_CLASS = "notation-playing";

function eventElements(event: NoteTimingEvent): Element[] {
  return (event.elements ?? []).flat();
}

export function useNotationPlayback({
  abcjs,
  bpm,
  tune,
}: {
  abcjs: Abcjs | null;
  bpm: number;
  tune: TuneObject | null;
}) {
  const piano = useInstrument("piano");
  const [bar, setBar] = useState<number | null>(null);
  const timing = useRef<TimingCallbacks | null>(null);
  const lit = useRef<Element[]>([]);

  // Another width draws the staff anew, so the notes left to play light up on the new one.
  useEffect(() => {
    const callbacks = timing.current;

    if (!tune || !callbacks) {
      return;
    }

    const seconds = callbacks.currentMillisecond() / MS_PER_SECOND;
    callbacks.stop();
    callbacks.replaceTarget(tune);

    if (seconds > 0) {
      callbacks.start(seconds, "seconds");
    }
  }, [tune]);

  function light(elements: Element[]) {
    lit.current.forEach((element) => element.classList.remove(PLAYING_CLASS));
    elements.forEach((element) => element.classList.add(PLAYING_CLASS));
    lit.current = elements;
  }

  function stop() {
    timing.current?.stop();
    timing.current = null;
    piano.stop();
    light([]);
    setBar(null);
  }

  useEffect(
    () => () => {
      timing.current?.stop();
      timing.current = null;
      lit.current.forEach((element) => element.classList.remove(PLAYING_CLASS));
      lit.current = [];
      setBar(null);
    },
    [],
  );

  /** The notes light up once they sound, or at once when the piano can't load. */
  async function followSound(callbacks: TimingCallbacks, sound: Promise<void>) {
    await sound;

    if (timing.current === callbacks) {
      callbacks.start();
    }
  }

  function play() {
    if (!abcjs || !tune) {
      return;
    }

    stop();

    const callbacks = new abcjs.TimingCallbacks(tune, {
      eventCallback: (event) => {
        if (!event) {
          stop();
          return;
        }

        light(eventElements(event));
        setBar((event.measureNumber ?? 0) + 1);
      },
      qpm: bpm,
    });

    const events = callbacks.noteTimings.filter((event) => event.type === "event");

    timing.current = callbacks;
    setBar(1);

    void followSound(
      callbacks,
      piano.play(tuneSound({ beatLength: tune.getBeatLength(), bpm, events })),
    );
  }

  return { bar, isPlaying: bar !== null, play, sound: piano.status, stop };
}
