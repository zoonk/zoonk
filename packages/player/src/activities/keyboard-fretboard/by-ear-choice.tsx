"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
import { useTargetName } from "./keyboard-fretboard-header";
import { targetSound } from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

/**
 * A sound named by ear from choices needs no instrument to play, only the sound. Its name
 * appears at the check in room held for it from the start, over the notes shown as text for a
 * learner who can't listen, so the choices below hold still.
 */
export function ByEarChoice({
  content: { fields },
  labelId,
  phase,
}: ActivityRendererProps<"keyboardFretboard">) {
  const t = useExtracted();
  const nameOf = useTargetName();
  const instrument = useInstrument(fields.instruments.includes("piano") ? "piano" : "guitar");
  const isChecked = phase === "checked";

  const listening = useKeyboardListening({
    byEar: fields.byEar,
    onPlay: () => {
      instrument.stop();
      void instrument.play(targetSound(fields.target, fields.byEar));
    },
    phase,
    target: fields.target,
    unavailable: instrument.status === "unavailable",
  });

  return (
    <>
      <ActivityCanvas labelId={labelId}>
        <div className="flex flex-wrap items-center gap-2">
          {listening.earControls?.onPlay && (
            <ActivitySoundButton className="justify-start" onPlay={listening.earControls.onPlay}>
              {t("Play the sound")}
            </ActivitySoundButton>
          )}

          <div className="grid min-w-32 flex-1 basis-0 items-center *:col-start-1 *:row-start-1">
            {listening.soundAsText}

            <p className={cn("text-lg leading-tight font-semibold", !isChecked && "invisible")}>
              {nameOf(fields.target)}
            </p>
          </div>
        </div>

        <ActivitySoundNote status={instrument.status} />
      </ActivityCanvas>

      {listening.wayOut}
    </>
  );
}
