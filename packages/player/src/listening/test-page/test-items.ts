import { chordPitchClasses } from "@zoonk/core/library/activities/templates/_utils/music";
import { noteToMidi } from "../../activities/_utils/music-notes";
import { type TestInstrument, type TestItem } from "./test-instruments";

function chordItem(name: string): TestItem {
  const isMinor = name.endsWith("m");
  const quality = isMinor ? "minor" : "major";
  const root = isMinor ? name.slice(0, -1) : name;

  return {
    chord: { quality, root },
    target: { kind: "chord", pitchClasses: chordPitchClasses(root, quality) ?? [] },
  };
}

function noteItem(midi: number, writtenAbove = 0): TestItem {
  return { shownMidi: midi + writtenAbove, target: { kind: "note", midi } };
}

export function notesFrom(names: string): number[] {
  return names.split(" ").flatMap((name) => noteToMidi(name) ?? []);
}

export function testItems(instrument: TestInstrument, play: "chords" | "notes"): TestItem[] {
  return play === "chords" && instrument.chords
    ? instrument.chords.split(" ").map((name) => chordItem(name))
    : notesFrom(instrument.notes).map((midi) => noteItem(midi, instrument.writtenAbove));
}

/** A step, a third and back down to the note the singer chose, so all three sit in their range. */
const MAJOR_THIRD = 4;
const SUNG_STEPS = [0, 2, MAJOR_THIRD];

export function sungItems(held: number): TestItem[] {
  return SUNG_STEPS.map((step) => noteItem(held + step));
}
