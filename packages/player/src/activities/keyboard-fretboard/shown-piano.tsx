"use client";

import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { type NoteMarkKind } from "../_components/note-mark";
import { useHeardNotes } from "../_utils/use-heard-notes";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
import { HeardSound } from "./heard-sound";
import {
  KEYBOARD_FROM,
  pitchSpelling,
  shownSound,
  targetPitches,
  targetSound,
} from "./keyboard-fretboard-notes";
import { PianoKeys } from "./piano-keys";
import { useSoundName } from "./use-sound-name";

const NO_MARKS: ReadonlyMap<number, NoteMarkKind> = new Map();

type Props = ActivityRendererProps<"keyboardFretboard">;

/** A sound to hear while its keys light one by one: to watch, to answer about or to explain. */
export function ShownPiano({
  content: { fields },
  labelId,
  phase,
  preview = false,
  shown: words,
}: Props) {
  const t = useExtracted();
  const piano = useInstrument("piano");
  const shown = preview ? (fields.start ?? fields.target) : fields.target;
  const spell = pitchSpelling([fields.target, fields.start]);
  const { listNotes, nameOf } = useSoundName(spell);
  const pitches = targetPitches(shown);
  const isTune = shown.kind === "notes" && isKeyboardMelody({ target: shown });

  const sound = isTune
    ? targetSound(shown, fields.byEar)
    : shownSound(pitches.map((pitch) => KEYBOARD_FROM + pitch));

  const heard = useHeardNotes(sound);
  const lit = heard.isPlaying ? pitches.slice(0, heard.count) : pitches;
  const marks = new Map(lit.map((pitch) => [KEYBOARD_FROM + pitch, "heard" as const] as const));

  function listen() {
    piano.stop();
    void piano.play(sound);
    heard.start();
  }

  const isBefore = preview && !heard.isPlaying && !heard.isDone && !words?.isDone;
  const name = nameOf(pitches);
  const notes = listNotes(pitches);

  return (
    <ActivityCanvas labelId={labelId}>
      <PianoKeys marks={isBefore ? NO_MARKS : marks} spell={spell} />

      <HeardSound
        heard={heard}
        listen={listen}
        name={name}
        notes={notes}
        phase={phase}
        preview={preview}
        alternative={t("A piano keyboard from C to B. Pressed: {notes}.", { notes })}
        shown={words}
        status={piano.status}
      />
    </ActivityCanvas>
  );
}
