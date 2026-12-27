"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { FRETBOARD_SPAN, GuitarFretboard } from "../_components/guitar-fretboard";
import { type NoteMarkKind } from "../_components/note-mark";
import { ToolHand } from "../_components/tool-hand";
import { stringNoteMidi } from "../_utils/guitar-voicing";
import { together } from "../_utils/sound-events";
import { useFretboardLabels } from "../_utils/use-fretboard-labels";
import { useInstrument } from "../_utils/use-instrument";
import { useNoteNames } from "../_utils/use-music-labels";
import { type ActivityRendererProps } from "../activity-renderer";
import { FretWindow } from "./fret-window";
import {
  expectedPitches,
  fretOf,
  fretWindowStart,
  melodySound,
  pitchSpelling,
  targetSound,
  voicingFor,
  voicingPitches,
} from "./keyboard-fretboard-notes";
import { NoteSlots, markSlot } from "./note-slots";
import { PlayActions } from "./play-actions";
import { PlayedTry } from "./played-try";
import { useGuitarWork } from "./use-guitar-work";
import { usePlayedSound } from "./use-played-sound";
import { useSoundName } from "./use-sound-name";

const OCTAVE = 12;
const STRUM_GAP = 0.04;

type Props = ActivityRendererProps<"keyboardFretboard">;

/** Over the first fret, going to two others, so no place stands out. */
const HAND_CLASS = "top-9 left-1/3";

const HAND_WAY = [
  { x: 70, y: 88 },
  { x: 140, y: 176 },
] as const;

/** What a string shows once it was played: a try marks only what doesn't belong. */
function markString({
  fret,
  isChecked,
  right,
  stringIndex,
}: {
  fret: number | null | undefined;
  isChecked: boolean;
  right: ReadonlySet<number>;
  stringIndex: number;
}): NoteMarkKind {
  if (fret === null || fret === undefined) {
    return "new";
  }

  if (!right.has(stringNoteMidi(stringIndex, fret) % OCTAVE)) {
    return "wrong";
  }

  return isChecked ? "correct" : "new";
}

/** The neck to play on. Its sound is judged when the learner plays it, not while they look for it. */
export function GuitarBoard(props: Props) {
  const t = useExtracted();
  const { display, spoken } = useNoteNames();
  const { answer, content, expected, labelId, missed = false, phase } = props;
  const { check, fields } = content;
  const guitar = useInstrument("guitar");
  const { isTune, midis, press, remove, report, slots, target, voicing } = useGuitarWork(props);
  const spell = pitchSpelling([fields.target, fields.start]);
  const labels = useFretboardLabels(spell);
  const { nameOf } = useSoundName(spell);
  const isChecked = phase === "checked";
  const isPlayed = check.kind === "interaction";
  const right = new Set(isChecked ? expectedPitches(expected, target) : target);
  const played = isTune ? midis.map((midi) => midi % OCTAVE) : voicingPitches(voicing);
  const sound = isTune ? melodySound(midis) : together(midis, { gap: STRUM_GAP });

  const play = usePlayedSound({ answer, content, instrument: guitar, phase, report, sound });

  // The neck opens where the sound can be played, so its other frets are rarely needed.
  const needed = isTune
    ? fretOf(Math.max(...targetSound(fields.target).map(({ midi }) => midi)))
    : voicingFor(target);

  const neededFret = fretWindowStart(needed, FRETBOARD_SPAN);
  const [firstFret, setFirstFret] = useState(neededFret);

  function pressString(stringIndex: number, fret: number | null) {
    play.touch();
    press(stringIndex, fret);

    if (fret !== null) {
      void guitar.play(together([stringNoteMidi(stringIndex, fret)]));
    }
  }

  const isMarked = missed || isChecked;

  function markOf(stringIndex: number) {
    return markString({
      fret: isTune || !isMarked ? null : voicing[stringIndex],
      isChecked,
      right,
      stringIndex,
    });
  }

  return (
    <ActivityCanvas labelId={labelId}>
      {isTune && isPlayed && (
        <NoteSlots
          count={slots.length}
          disabled={play.isBusy}
          markOf={(index) => (isMarked ? markSlot(slots[index], target[index]) : null)}
          nameOf={(midi) => ({ shown: display(spell(midi)), spoken: spoken(spell(midi)) })}
          notes={slots}
          onRemove={remove}
        />
      )}

      <div className="relative">
        <GuitarFretboard
          {...labels}
          disabled={play.isBusy}
          firstFret={firstFret}
          isMelody={isTune}
          label={t("Guitar strings")}
          markOf={markOf}
          onChange={pressString}
          voicing={voicing}
        />
        {play.showsHand && <ToolHand className={HAND_CLASS} through={HAND_WAY} />}
      </div>

      {neededFret > 1 && (
        <FretWindow firstFret={firstFret} isChecked={isChecked} setFirstFret={setFirstFret} />
      )}

      {play.soundAsText}
      <ActivitySoundNote status={guitar.status} />

      <ActivityTextAlternative aria-live="polite">
        {t("A guitar neck. Playing: {notes}.", {
          notes:
            played.length > 0 ? played.map((pitch) => spoken(spell(pitch))).join(", ") : t("none"),
        })}
      </ActivityTextAlternative>

      {play.isAnswering && (
        <PlayActions
          asksToListen={play.asksToListen}
          canListen={play.canListen}
          disabled={midis.length === 0 || (isTune && midis.length < slots.length)}
          isBusy={play.isSounding}
          onListen={play.listen}
          onPlay={play.tryIt}
        />
      )}

      {missed && <PlayedTry content={content} name={isTune ? null : nameOf(played)} />}
    </ActivityCanvas>
  );
}
