"use client";

import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { FRETBOARD_SPAN, GuitarFretboard } from "../_components/guitar-fretboard";
import { ListenAction } from "../_components/listen-action";
import { TryResult } from "../_components/try-result";
import { oneByOne } from "../_utils/sound-events";
import { useFretboardLabels } from "../_utils/use-fretboard-labels";
import { useHeardNotes } from "../_utils/use-heard-notes";
import { useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  NO_STRINGS,
  fretOf,
  fretWindowStart,
  pitchSpelling,
  targetPitches,
  targetSound,
  voicingFor,
  voicingMidis,
} from "./keyboard-fretboard-notes";
import { useSoundName } from "./use-sound-name";

const SHOW_GAP = 0.3;

type Props = ActivityRendererProps<"keyboardFretboard">;

/** The strings of a shape one after another, each showing as it sounds. */
export function ShownGuitar({ content: { fields }, labelId, phase }: Props) {
  const t = useExtracted();
  const guitar = useInstrument("guitar");
  const shown = phase === "explore" ? fields.target : (fields.start ?? fields.target);
  const spell = pitchSpelling([fields.target, fields.start]);
  const labels = useFretboardLabels(spell);
  const { listNotes, nameOf } = useSoundName(spell);
  const pitches = targetPitches(shown);
  const isTune = shown.kind === "notes" && isKeyboardMelody({ target: shown });
  const voicing = isTune ? NO_STRINGS : (voicingFor(pitches) ?? NO_STRINGS);

  const sound = isTune
    ? targetSound(shown, fields.byEar)
    : oneByOne(voicingMidis(voicing), SHOW_GAP);

  const heard = useHeardNotes(sound);
  const isWatched = phase !== "explore";
  const strings = voicing.flatMap((fret, index) => (fret === null ? [] : [index]));
  const lit = new Set(strings.slice(0, heard.count));
  const note = isTune ? sound[heard.count - 1]?.midi : undefined;

  const shape = heard.isPlaying
    ? voicing.map((fret, index) => (lit.has(index) || !fret ? fret : 0))
    : voicing;

  function listen() {
    guitar.stop();
    void guitar.play(sound);
    heard.start();
  }

  const name = nameOf(pitches);
  const notes = listNotes(pitches);

  return (
    <ActivityCanvas labelId={labelId}>
      <GuitarFretboard
        {...labels}
        firstFret={fretWindowStart(voicing, FRETBOARD_SPAN)}
        label={t("Guitar strings")}
        voicing={isTune ? fretOf(note) : shape}
      />

      {!isWatched && (
        <ActivitySoundButton onPlay={listen}>{t("Play the sound")}</ActivitySoundButton>
      )}

      <ActivitySoundNote status={guitar.status} />
      <ActivityTextAlternative>
        {t("A guitar neck. Playing: {notes}.", { notes })}
      </ActivityTextAlternative>

      {isWatched && heard.isDone && (
        <TryResult
          line={name === notes ? null : notes}
          onReplay={listen}
          tone="neutral"
          word={name}
        />
      )}
      {isWatched && !heard.isDone && <ListenAction busy={heard.isPlaying} onPress={listen} />}
    </ActivityCanvas>
  );
}
