"use client";

import { ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAction } from "../_components/listen-action";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
import { targetSound } from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

/** A sound named by ear from choices needs no instrument to play, only the sound. */
export function ByEarChoice({
  content: { fields },
  phase,
}: ActivityRendererProps<"keyboardFretboard">) {
  const instrument = useInstrument(fields.instruments.includes("piano") ? "piano" : "guitar");

  const listening = useKeyboardListening({
    byEar: fields.byEar,
    phase,
    target: fields.target,
    unavailable: instrument.status === "unavailable",
  });

  function play() {
    instrument.stop();
    void instrument.play(targetSound(fields.target, fields.byEar));
  }

  return (
    <>
      {listening.soundAsText}
      <ActivitySoundNote status={instrument.status} />
      {phase !== "checked" && listening.canListen && <ListenAction onPress={play} />}
    </>
  );
}
