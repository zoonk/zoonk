import { useState } from "react";
import { type SoundEvent } from "../_utils/sound-events";
import { soundTime } from "../_utils/use-heard-notes";
import { type useInstrument } from "../_utils/use-instrument";
import { useTimedCheck } from "../_utils/use-timed-check";
import { type ActivityRendererProps } from "../activity-renderer";
import { targetSound } from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

/**
 * Playing on either instrument: the learner's notes sound, and once they've rung they're checked.
 * By ear, the sound to find comes first (`asksToListen`).
 */
export function usePlayedSound({
  answer,
  content: { check, fields },
  instrument,
  phase,
  report,
  sound,
}: Pick<ActivityRendererProps<"keyboardFretboard">, "answer" | "content" | "phase"> & {
  instrument: ReturnType<typeof useInstrument>;
  /** Hands the lesson the notes as they stand, for a press that changed none of them. */
  report: () => void;
  sound: readonly SoundEvent[];
}) {
  const [touched, setTouched] = useState(false);
  const [hasHeard, setHasHeard] = useState(answer !== null);
  const tried = useTimedCheck(soundTime(sound));
  const isAnswering = check.kind === "interaction" && phase !== "checked";

  const listening = useKeyboardListening({
    byEar: fields.byEar,
    phase,
    target: fields.target,
    unavailable: instrument.status === "unavailable",
  });

  const asksToListen = isAnswering && listening.canListen && !hasHeard;

  return {
    asksToListen,
    canListen: listening.canListen,
    isAnswering,
    isBusy: phase === "checked" || tried.isRunning,
    isSounding: tried.isRunning,
    listen: () => {
      setHasHeard(true);
      instrument.stop();
      void instrument.play(targetSound(fields.target, fields.byEar));
    },
    showsHand: isAnswering && !answer && !touched && !asksToListen,
    soundAsText: listening.soundAsText,
    touch: () => setTouched(true),
    tryIt: () => {
      setTouched(true);
      report();
      instrument.stop();
      void instrument.play(sound);
      tried.start();
    },
  };
}
