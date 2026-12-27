"use client";

import { useExtracted } from "next-intl";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { ToolHand } from "../_components/tool-hand";
import { type SoundEvent, together } from "../_utils/sound-events";
import { useInstrument } from "../_utils/use-instrument";
import { useNoteNames } from "../_utils/use-music-labels";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  KEYBOARD_FROM,
  answeringMarks,
  checkedMarks,
  expectedPitches,
  melodySound,
  pitchSpelling,
  targetPitches,
} from "./keyboard-fretboard-notes";
import { NoteSlots, markSlot } from "./note-slots";
import { PianoKeys } from "./piano-keys";
import { PlayActions } from "./play-actions";
import { PlayedTry } from "./played-try";
import { usePianoWork } from "./use-piano-work";
import { usePlayedSound } from "./use-played-sound";
import { useSoundName } from "./use-sound-name";

const OCTAVE = 12;
const CHORD_GAP = 0.03;

type Props = ActivityRendererProps<"keyboardFretboard">;

/** Where the hand starts: over the white keys, going to two others, so none stands out. */
const HAND_CLASS = "top-[52%] left-[5%]";

const HAND_WAY = [
  { x: 130, y: 0 },
  { x: 250, y: 0 },
] as const;

/** One octave to play on. Its sound is judged when the learner plays it, not while they look for it. */
export function PianoBoard(props: Props) {
  const t = useExtracted();
  const { spoken, display } = useNoteNames();
  const { answer, content, expected, labelId, missed = false, phase } = props;
  const { check, fields } = content;
  const piano = useInstrument("piano");
  const { count, isTune, press, pressed, remove, report, slots, target } = usePianoWork(props);
  const start = targetPitches(fields.start);
  const spell = pitchSpelling([fields.target, fields.start]);
  const { nameOf } = useSoundName(spell);
  const isChecked = phase === "checked";
  const isPlayed = check.kind === "interaction";
  const showsAnswer = isChecked && isPlayed && !isTune;
  const midis = pressed.map((pitch) => KEYBOARD_FROM + pitch);

  const sound: SoundEvent[] = isTune ? melodySound(midis) : together(midis, { gap: CHORD_GAP });

  const play = usePlayedSound({ answer, content, instrument: piano, phase, report, sound });

  const marks = showsAnswer
    ? checkedMarks({ expected: expectedPitches(expected, target), pressed })
    : answeringMarks({ missed, pressed: isTune ? [] : pressed, start, target });

  function pressKey(midi: number) {
    const pitch = midi % OCTAVE;
    play.touch();

    if (isTune || !pressed.includes(pitch)) {
      void piano.play(together([midi]));
    } else {
      piano.stop();
    }

    press(pitch);
  }

  const isMarked = missed || isChecked;

  return (
    <ActivityCanvas labelId={labelId}>
      {isTune && isPlayed && (
        <NoteSlots
          count={count}
          disabled={play.isBusy}
          markOf={(index) => (isMarked ? markSlot(slots[index], target[index]) : null)}
          nameOf={(pitch) => ({ shown: display(spell(pitch)), spoken: spoken(spell(pitch)) })}
          notes={slots}
          onRemove={remove}
        />
      )}

      <div className="relative">
        <PianoKeys
          disabled={play.isBusy}
          marks={marks}
          onPress={pressKey}
          pressed={isTune ? undefined : (midi) => pressed.includes(midi % OCTAVE)}
          spell={spell}
        />
        {play.showsHand && <ToolHand className={HAND_CLASS} through={HAND_WAY} />}
      </div>

      {play.soundAsText}
      <ActivitySoundNote status={piano.status} />

      <ActivityTextAlternative aria-live="polite">
        {t("A piano keyboard from C to B. Pressed: {notes}.", {
          notes:
            pressed.length > 0
              ? pressed.map((pitch) => spoken(spell(pitch))).join(", ")
              : t("none"),
        })}
      </ActivityTextAlternative>

      {play.isAnswering && (
        <PlayActions
          asksToListen={play.asksToListen}
          canListen={play.canListen}
          disabled={pressed.length === 0 || (isTune && pressed.length < count)}
          isBusy={play.isSounding}
          onListen={play.listen}
          onPlay={play.tryIt}
        />
      )}

      {missed && <PlayedTry content={content} name={isTune ? null : nameOf(pressed)} />}
    </ActivityCanvas>
  );
}
