"use client";

import { useExtracted } from "next-intl";
import { type NoteMarkKind } from "../_components/note-mark";
import { PianoKeyboard } from "../_components/piano-keyboard";
import { useNoteNames } from "../_utils/use-music-labels";
import { KEYBOARD_FROM, KEYBOARD_TO } from "./keyboard-fretboard-notes";

/** The octave, its marks named and spoken in the learner's language. */
export function PianoKeys({
  disabled,
  marks,
  onPress,
  pressed,
  spell,
}: {
  disabled?: boolean;
  marks: ReadonlyMap<number, NoteMarkKind>;
  onPress?: (midi: number) => void;
  pressed?: (midi: number) => boolean;
  spell: (pitch: number) => string;
}) {
  const t = useExtracted();
  const { display, spoken } = useNoteNames();

  return (
    <PianoKeyboard
      disabled={disabled}
      from={KEYBOARD_FROM}
      label={t("Piano keys")}
      marks={marks}
      nameOf={(midi) => display(spell(midi))}
      onPress={onPress}
      pressed={pressed}
      spokenNameOf={(midi) => spoken(spell(midi))}
      to={KEYBOARD_TO}
    />
  );
}
