"use client";

import { MAX_ANSWER_ITEMS } from "@zoonk/core/library/activities/answer-limits";
import {
  isKeyboardMelody,
  pitchSpelling,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { isSameList } from "@zoonk/utils/same-list";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { type NoteMarkKind } from "../_components/note-mark";
import { PianoKeyboard } from "../_components/piano-keyboard";
import { together } from "../_utils/sound-events";
import { useInstrument } from "../_utils/use-instrument";
import { useNoteNames } from "../_utils/use-music-labels";
import { usePracticeState } from "../_utils/use-practice-state";
import { useWrongPart } from "../_utils/wrong-part";
import { type ActivityRendererProps } from "../activity-renderer";
import { ByEarChoice } from "./by-ear-choice";
import { GuitarMirror } from "./guitar-mirror";
import { GuitarOnlyBoard } from "./guitar-only-board";
import { KeyboardFretboardHeader, KeyboardHalfStepHint } from "./keyboard-fretboard-header";
import {
  KEYBOARD_FROM,
  KEYBOARD_TO,
  answeringMarks,
  checkedMarks,
  expectedPitches,
  initialPitches,
  keyboardHeading,
  melodySound,
  pitchesToNotes,
  targetPitches,
  targetSound,
  togglePitch,
} from "./keyboard-fretboard-notes";
import { useKeyboardListening } from "./use-keyboard-listening";

const pressedSchema = z.array(z.number());

type KeyboardFretboardProps = ActivityRendererProps<"keyboardFretboard">;

const OCTAVE = 12;
const CHORD_GAP = 0.03;

function PianoBoard(props: KeyboardFretboardProps) {
  const t = useExtracted();
  const { display, spoken } = useNoteNames();
  const { content, expected, labelId, onAnswerChange, phase, preview } = props;
  const { check, fields } = content;
  const piano = useInstrument("piano");
  const isMelody = isKeyboardMelody(fields);

  const [pressed, setPressed] = usePracticeState("pressed", pressedSchema, () =>
    preview ? targetPitches(fields.start) : initialPitches(props),
  );

  const isChecked = phase === "checked";
  const start = targetPitches(fields.start);
  const target = targetPitches(fields.target);
  const spell = pitchSpelling([fields.target, fields.start]);

  const showAnswer = isChecked && check.kind === "interaction" && !isMelody;

  const shown = showAnswer ? expectedPitches(expected, target) : pressed;
  const notes = pressed.map((pitch) => spell(pitch));

  const wrong = useWrongPart();

  const marks: Map<number, NoteMarkKind> = showAnswer
    ? checkedMarks({ expected: shown, pressed: check.kind === "interaction" ? pressed : shown })
    : answeringMarks({ pressed, start });

  if (wrong !== null) {
    marks.set(KEYBOARD_FROM + Number(wrong), "wrong");
  }

  function update(next: number[]) {
    setPressed(next);

    if (isMelody) {
      piano.stop();
    }

    if (check.kind === "interaction") {
      onAnswerChange(next.length > 0 ? { kind: "notes", notes: pitchesToNotes(next) } : null);
    }
  }

  function handlePress(midi: number) {
    if (isMelody && pressed.length >= MAX_ANSWER_ITEMS) {
      return;
    }

    const pitch = midi % OCTAVE;
    const next = isMelody ? [...pressed, pitch] : togglePitch(pressed, pitch);
    update(next);

    if (next.includes(pitch)) {
      void piano.play(together([midi]));
    } else {
      piano.stop();
    }
  }

  function playTarget() {
    piano.stop();
    void piano.play(targetSound(fields.target, fields.byEar));
  }

  function hearNotes() {
    const midis = shown.map((pitch) => KEYBOARD_FROM + pitch);
    piano.stop();

    if (isMelody && phase === "explore" && isSameList(shown, target)) {
      void piano.play(targetSound(fields.target, fields.byEar));
      return;
    }

    void piano.play(isMelody ? melodySound(midis) : together(midis, { gap: CHORD_GAP }));
  }

  const listening = useKeyboardListening({
    byEar: preview ? undefined : fields.byEar,
    onPlay: playTarget,
    phase,
    target: fields.target,
    unavailable: piano.status === "unavailable",
  });

  return (
    <ActivityCanvas labelId={labelId}>
      {!preview && (
        <KeyboardFretboardHeader
          byEar={listening.earControls}
          checked={isChecked}
          interaction={check.kind === "interaction"}
          isMelody={isMelody}
          heading={keyboardHeading({ content, phase, shown })}
          notes={shown.map((pitch) => spell(pitch))}
          onHear={hearNotes}
          onUndo={() => update(pressed.slice(0, -1))}
          start={fields.start}
          target={fields.target}
        />
      )}

      <PianoKeyboard
        disabled={isChecked}
        from={KEYBOARD_FROM}
        label={t("Piano keys")}
        marks={marks}
        nameOf={(midi) => display(spell(midi))}
        onPress={isChecked ? undefined : handlePress}
        pressed={isMelody ? undefined : (midi) => pressed.includes(midi % OCTAVE)}
        spokenNameOf={(midi) => spoken(spell(midi))}
        to={KEYBOARD_TO}
      />

      {listening.soundAsText}

      {fields.instruments.includes("guitar") && (
        <GuitarMirror
          className="border-border border-t pt-3"
          kindOf={(pitch) => marks.get(KEYBOARD_FROM + pitch) ?? "new"}
          pitches={isMelody ? shown.slice(-1) : shown}
          spell={spell}
        />
      )}

      {!preview && !fields.byEar && <KeyboardHalfStepHint start={start} target={target} />}
      <ActivitySoundNote status={piano.status} />

      <ActivityTextAlternative>
        {t("A piano keyboard from C to B. Pressed: {notes}.", {
          notes: notes.length > 0 ? notes.map((note) => spoken(note)).join(", ") : t("none"),
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

export function KeyboardFretboardActivity(props: KeyboardFretboardProps) {
  const { check, fields } = props.content;

  if (!props.preview && fields.byEar && check.kind === "choice" && props.phase !== "explore") {
    return <ByEarChoice {...props} />;
  }

  if (fields.instruments.includes("piano")) {
    return <PianoBoard {...props} />;
  }

  return <GuitarOnlyBoard {...props} />;
}
