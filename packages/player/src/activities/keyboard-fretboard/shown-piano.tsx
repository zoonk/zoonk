"use client";

import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAction } from "../_components/listen-action";
import { type NoteMarkKind } from "../_components/note-mark";
import { TryResult } from "../_components/try-result";
import { useHeardNotes } from "../_utils/use-heard-notes";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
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

/** A sound to hear while its keys light one by one: before the work, or inside an explanation. */
export function ShownPiano({ content: { fields }, labelId, phase }: Props) {
  const t = useExtracted();
  const piano = useInstrument("piano");
  const shown = phase === "explore" ? fields.target : (fields.start ?? fields.target);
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

  const isWatched = phase !== "explore";
  const isBefore = isWatched && !heard.isPlaying && !heard.isDone;
  const name = nameOf(pitches);
  const notes = listNotes(pitches);
  const isNamed = name !== notes;

  return (
    <ActivityCanvas labelId={labelId}>
      <PianoKeys marks={isBefore ? NO_MARKS : marks} spell={spell} />

      {!isWatched && (
        <ActivitySoundButton onPlay={listen}>{t("Play the sound")}</ActivitySoundButton>
      )}

      <ActivitySoundNote status={piano.status} />
      <ActivityTextAlternative>
        {t("A piano keyboard from C to B. Pressed: {notes}.", { notes })}
      </ActivityTextAlternative>

      {isWatched && heard.isDone && (
        <TryResult line={isNamed ? notes : null} onReplay={listen} tone="neutral" word={name} />
      )}
      {isWatched && !heard.isDone && <ListenAction busy={heard.isPlaying} onPress={listen} />}
    </ActivityCanvas>
  );
}
