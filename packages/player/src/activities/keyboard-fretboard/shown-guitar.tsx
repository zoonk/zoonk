"use client";

import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { TryResult } from "../../lesson/feedback/try-result";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { FRETBOARD_SPAN, GuitarFretboard } from "../_components/guitar-fretboard";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { type GuitarVoicing } from "../_utils/guitar-voicing";
import { type SoundEvent, oneByOne } from "../_utils/sound-events";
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
  writtenNote,
} from "./keyboard-fretboard-notes";
import { useSoundName } from "./use-sound-name";

const SHOW_GAP = 0.3;

type Props = ActivityRendererProps<"keyboardFretboard">;

/** What the neck shows while its sound plays, and at rest. */
function shapeNow({
  heard,
  isPreview,
  isTune,
  sound,
  voicing,
}: {
  heard: ReturnType<typeof useHeardNotes>;
  isPreview: boolean;
  isTune: boolean;
  sound: readonly SoundEvent[];
  voicing: GuitarVoicing;
}): GuitarVoicing {
  if (isTune) {
    // Two notes of a tune can share a string, so at rest only a lone one can show.
    const alone = sound.length === 1 && !isPreview ? sound[0] : undefined;
    return fretOf((sound[heard.count - 1] ?? alone)?.midi);
  }

  if (!heard.isPlaying) {
    return voicing;
  }

  const strings = voicing.flatMap((fret, index) => (fret === null ? [] : [index]));
  const lit = new Set(strings.slice(0, heard.count));
  return voicing.map((fret, index) => (lit.has(index) || !fret ? fret : 0));
}

/** The strings of a shape one after another, each showing as it sounds: to watch, or to answer about. */
export function ShownGuitar({ content: { fields }, labelId, phase, preview = false }: Props) {
  const t = useExtracted();
  const guitar = useInstrument("guitar");
  const shown = preview ? (fields.start ?? fields.target) : fields.target;
  const spell = pitchSpelling([fields.target, fields.start]);
  const labels = useFretboardLabels(spell);
  const { listNotes, nameOf } = useSoundName(spell);
  const pitches = targetPitches(shown);
  const isTune = shown.kind === "notes" && isKeyboardMelody({ target: shown });
  const voicing = isTune ? NO_STRINGS : (voicingFor(pitches, writtenNote(shown)) ?? NO_STRINGS);

  const sound = isTune
    ? targetSound(shown, fields.byEar)
    : oneByOne(voicingMidis(voicing), SHOW_GAP);

  const heard = useHeardNotes(sound);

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
        voicing={shapeNow({ heard, isPreview: preview, isTune, sound, voicing })}
      />

      {phase === "explore" && (
        <ActivitySoundButton onPlay={listen}>{t("Play the sound")}</ActivitySoundButton>
      )}

      <ActivitySoundNote status={guitar.status} />
      <ActivityTextAlternative>
        {t("A guitar neck. Playing: {notes}.", { notes })}
      </ActivityTextAlternative>

      {preview && heard.isDone && (
        <TryResult
          line={name === notes ? null : notes}
          onReplay={listen}
          tone="neutral"
          word={name}
        />
      )}
      {preview && !heard.isDone && <ListenAction busy={heard.isPlaying} onPress={listen} />}
      {!preview && phase === "answering" && <ListenAgain onPress={listen} />}
    </ActivityCanvas>
  );
}
