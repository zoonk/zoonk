"use client";

import { useHoldPlayback } from "@zoonk/ui/hooks/use-hold-playback";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";

const MIDDLE_C = 261.63;
const SEMITONES = 12;
const MOST_NOTES = 3;
const VOLUME = 0.2;
const SILENCE = 0.0001;
const ATTACK = 0.02;
const RING = 1.2;

/** Ten white keys from middle C, and the black ones between them: each one's place in white keys. */
const WHITE_KEYS = ["C", "D", "E", "F", "G", "A", "B", "C", "D", "E"].map((name, index) => ({
  at: index,
  name,
  note: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16][index] ?? 0,
}));

const BLACK_KEYS = [
  { at: 0, name: "D♭", note: 1 },
  { at: 1, name: "E♭", note: 3 },
  { at: 3, name: "G♭", note: 6 },
  { at: 4, name: "A♭", note: 8 },
  { at: 5, name: "B♭", note: 10 },
  { at: 7, name: "D♭", note: 13 },
  { at: 8, name: "E♭", note: 15 },
];

const C_MAJOR: readonly number[] = [0, 4, 7];

function ring(audio: AudioContext, note: number) {
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;

  tone.type = "triangle";
  tone.frequency.value = MIDDLE_C * 2 ** (note / SEMITONES);
  gain.gain.setValueAtTime(SILENCE, now);
  gain.gain.exponentialRampToValueAtTime(VOLUME, now + ATTACK);
  gain.gain.exponentialRampToValueAtTime(SILENCE, now + RING);
  tone.connect(gain).connect(audio.destination);
  tone.start();
  tone.stop(now + RING);
}

/** A lesson's keyboard, light enough for a page: a tap plays a key and keeps it held. */
export function PlayablePiano() {
  const t = useExtracted("homePlay");
  const [held, setHeld] = useState(C_MAJOR);
  const audio = useRef<AudioContext>(null);
  const holdPlayback = useHoldPlayback();

  const press = (note: number) => {
    holdPlayback();
    audio.current ??= new AudioContext();
    void audio.current.resume();
    ring(audio.current, note);

    setHeld((notes) =>
      notes.includes(note)
        ? notes.filter((other) => other !== note)
        : [...notes, note].slice(-MOST_NOTES),
    );
  };

  const drawKey = ({ at, name, note }: (typeof BLACK_KEYS)[number], black: boolean) => {
    const style: CSSPropertiesWithVariables = { "--key": String(at) };

    return (
      <button
        aria-label={name}
        aria-pressed={held.includes(note)}
        className="st-play-key"
        data-black={black || undefined}
        data-slot="piano-key"
        data-high={note >= SEMITONES || undefined}
        key={note}
        onPointerDown={() => press(note)}
        onClick={(event) => {
          // A pointer already played it on the way down; a keyboard's press arrives only here.
          if (event.detail === 0) {
            press(note);
          }
        }}
        style={style}
        type="button"
      >
        <span>{name}</span>
      </button>
    );
  };

  return (
    <div aria-label={t("Piano keys you can play")} className="st-play-keys" role="group">
      {WHITE_KEYS.map((key) => drawKey(key, false))}
      {BLACK_KEYS.map((key) => drawKey(key, true))}
    </div>
  );
}
