"use client";

import {
  isKeyboardMelody,
  noteToMidi,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { z } from "zod";
import { GUITAR_TUNING, type GuitarVoicing, stringNoteMidi } from "../_utils/guitar-voicing";
import { midiToNote } from "../_utils/music-notes";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  NO_STRINGS,
  emptySlot,
  fillSlot,
  initialPitches,
  targetPitches,
  tuneSlots,
  voicingFor,
  voicingMidis,
  writtenNote,
} from "./keyboard-fretboard-notes";

const LOOSE_STRINGS: GuitarVoicing = GUITAR_TUNING.map(() => 0);
const slotsSchema = z.array(z.int().nullable());
const voicingSchema = z.array(z.number().nullable());

type Props = ActivityRendererProps<"keyboardFretboard">;

function withFret(voicing: GuitarVoicing, stringIndex: number, fret: number | null) {
  return voicing.map((current, index) => (index === stringIndex ? fret : current));
}

/** Where the learner's fingers are, or a tune's places as they fill. */
export function useGuitarWork(props: Props) {
  const { answer, content, onAnswerChange } = props;
  const { fields } = content;
  const isTune = isKeyboardMelody(fields);
  const target = targetPitches(fields.target);
  const saved = answer?.kind === "notes" ? answer.notes : [];

  const [slots, setSlots] = usePracticeState("melody", slotsSchema, () =>
    isTune
      ? tuneSlots(
          target.length,
          saved.flatMap((note) => noteToMidi(note) ?? []),
        )
      : [],
  );

  const [voicing, setVoicing] = usePracticeState<GuitarVoicing>("voicing", voicingSchema, () => {
    if (isTune) {
      return NO_STRINGS;
    }

    return (
      voicingFor(initialPitches(props), saved[0] ?? writtenNote(fields.start)) ?? LOOSE_STRINGS
    );
  });

  const melody = slots.filter((midi): midi is number => midi !== null);
  const midis = isTune ? melody : voicingMidis(voicing);

  function answerWith(notes: readonly number[], isWhole: boolean) {
    onAnswerChange(
      isWhole && notes.length > 0
        ? { kind: "notes", notes: notes.map((midi) => midiToNote(midi)) }
        : null,
    );
  }

  function updateSlots(next: (number | null)[]) {
    setSlots(next);
    const notes = next.filter((midi): midi is number => midi !== null);
    answerWith(notes, notes.length === next.length);
  }

  /** The notes as they stand, for a press that changed none of them. */
  function report() {
    answerWith(midis, !isTune || midis.length === slots.length);
  }

  return {
    isTune,
    midis,
    press: (stringIndex: number, fret: number | null) => {
      if (isTune) {
        if (fret !== null) {
          setVoicing(withFret(NO_STRINGS, stringIndex, fret));
          updateSlots(fillSlot(slots, stringNoteMidi(stringIndex, fret)));
        }

        return;
      }

      const next = withFret(voicing, stringIndex, fret);
      setVoicing(next);
      answerWith(voicingMidis(next), true);
    },
    remove: (index: number) => updateSlots(emptySlot(slots, index)),
    report,
    slots,
    target,
    voicing,
  };
}
