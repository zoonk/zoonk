"use client";

import { useState } from "react";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { answersOnTouch } from "../_utils/hands-on-tools";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
import { targetSound } from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

/** A sound named by ear from choices needs no instrument to play, only the sound. */
export function ByEarChoice({ content, phase }: ActivityRendererProps<"keyboardFretboard">) {
  const { fields } = content;
  const [hasHeard, setHasHeard] = useState(false);
  const instrument = useInstrument(fields.instruments.includes("piano") ? "piano" : "guitar");

  const listening = useKeyboardListening({
    byEar: fields.byEar,
    phase,
    target: fields.target,
    unavailable: instrument.status === "unavailable",
  });

  function play() {
    setHasHeard(true);
    instrument.stop();
    void instrument.play(targetSound(fields.target, fields.byEar));
  }

  // Where tapping an option isn't the whole answer, Check needs the bar once the sound was heard.
  const Listen = hasHeard && !answersOnTouch(content) ? ListenAgain : ListenAction;

  return (
    <>
      {listening.soundAsText}
      <ActivitySoundNote status={instrument.status} />
      {phase !== "checked" && listening.canListen && <Listen onPress={play} />}
    </>
  );
}
