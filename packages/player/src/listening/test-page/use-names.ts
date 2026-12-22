"use client";

import { pitchClass } from "@zoonk/core/library/activities/templates/_utils/music";
import { midiToNote, pitchClassName, spellChord } from "../../activities/_utils/music-notes";
import { useChordName, useNoteNames } from "../../activities/_utils/use-music-labels";
import { type TestItem } from "./test-instruments";

const OCTAVE_DIGITS = /-?\d+$/u;

export function useNames() {
  const { display } = useNoteNames();
  const chordName = useChordName();

  function noteName(midi: number): string {
    const note = midiToNote(midi);
    const octave = OCTAVE_DIGITS.exec(note)?.[0] ?? "";
    return `${display(note.replace(OCTAVE_DIGITS, ""))}${octave}`;
  }

  function itemName(item: TestItem): string {
    if (item.chord) {
      return chordName(item.chord.root, item.chord.quality);
    }

    return item.target.kind === "note" ? noteName(item.shownMidi ?? item.target.midi) : "";
  }

  /** A chord's own notes keep its spelling: E major has G♯, never A♭. */
  function pitchNames(pitches: readonly number[], chord?: TestItem["chord"]): string {
    const spelled = chord ? spellChord(chord.root, chord.quality) : [];

    return pitches
      .map((pitch) => spelled.find((name) => pitchClass(name) === pitch) ?? pitchClassName(pitch))
      .map((name) => display(name))
      .join(", ");
  }

  return { itemName, noteName, pitchNames };
}
