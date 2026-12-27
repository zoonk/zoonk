"use client";

import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import { z } from "zod";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  emptySlot,
  fillSlot,
  initialPitches,
  pitchesToNotes,
  pressPitch,
  targetPitches,
  tuneSlots,
} from "./keyboard-fretboard-notes";

const notesSchema = z.array(z.number().nullable());

type Props = ActivityRendererProps<"keyboardFretboard">;

/** The keys the learner has down, or a tune's places as they fill. */
export function usePianoWork(props: Props) {
  const { content, onAnswerChange } = props;
  const { check, fields } = content;
  const isTune = isKeyboardMelody(fields);
  const target = targetPitches(fields.target);
  const count = target.length;

  const [slots, setSlots] = usePracticeState("notes", notesSchema, () => {
    const pitches = initialPitches(props);
    return isTune ? tuneSlots(count, pitches) : pitches;
  });

  const pressed = slots.filter((note): note is number => note !== null);

  function report(next: readonly (number | null)[]) {
    const notes = next.filter((note): note is number => note !== null);
    const isWhole = notes.length > 0 && notes.length === next.length;

    if (check.kind === "interaction") {
      onAnswerChange(isWhole ? { kind: "notes", notes: pitchesToNotes(notes) } : null);
    }
  }

  function update(next: (number | null)[]) {
    setSlots(next);
    report(next);
  }

  return {
    count,
    isTune,
    press: (pitch: number) =>
      update(
        isTune
          ? fillSlot(slots, pitch)
          : pressPitch({ pitch, pitches: pressed, start: targetPitches(fields.start), target }),
      ),
    pressed,
    remove: (index: number) => update(emptySlot(slots, index)),
    /** The notes as they stand, for a press that changed none of them. */
    report: () => report(slots),
    slots,
    target,
  };
}
