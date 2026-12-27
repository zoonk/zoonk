import { describe, expect, it } from "vitest";
import {
  answeringMarks,
  checkedMarks,
  fillSlot,
  pitchesToNotes,
  pressPitch,
  targetPitches,
  targetSound,
  voicingFor,
  voicingPitches,
} from "./keyboard-fretboard-notes";

const cMinor = { kind: "chord", quality: "minor", root: "C" } as const;

describe("keyboard notes", () => {
  it("reads chord and note targets as pitch classes", () => {
    expect(targetPitches(cMinor)).toStrictEqual([0, 3, 7]);
    expect(targetPitches({ kind: "notes", notes: ["G", "B", "D4"] })).toStrictEqual([7, 11, 2]);
    expect(targetPitches()).toStrictEqual([]);
  });

  it("hears bare intervals rising by ear and respects repeated notes and written octaves", () => {
    const target = { kind: "notes" as const, notes: ["G", "C", "C", "E3", "D3"] };

    expect(targetSound(target, true).map((event) => event.midi)).toStrictEqual([
      67, 72, 72, 52, 50,
    ]);

    expect(targetSound(target).map((event) => event.midi)).toStrictEqual([67, 60, 60, 52, 50]);
  });

  it("changes only the asked note, whichever keys were tried before", () => {
    const change = { start: [0, 4, 7], target: [0, 3, 7] };

    expect(pressPitch({ ...change, pitch: 2, pitches: [0, 4, 7] })).toHaveLength(3);
    expect(pressPitch({ ...change, pitch: 3, pitches: [2, 4, 7] })).toStrictEqual([0, 3, 7]);
    expect(pressPitch({ ...change, pitch: 4, pitches: [0, 4, 7] })).toStrictEqual([0, 7]);
    expect(pressPitch({ ...change, pitch: 3, pitches: [0, 7] })).toStrictEqual([0, 3, 7]);
  });

  it("never leaves a chord with more keys than it has", () => {
    expect(
      pressPitch({ pitch: 11, pitches: [0, 4, 7], start: [], target: [7, 11, 2] }),
    ).toStrictEqual([4, 7, 11]);
  });

  it("puts a note where another was taken out of the tune", () => {
    expect(fillSlot([0, null, 7], 4)).toStrictEqual([0, 4, 7]);
    expect(pitchesToNotes([0, 3, 7])).toStrictEqual(["C4", "D#4", "G4"]);
  });

  it("marks only what a try got wrong, then right, wrong and missing ones", () => {
    expect(
      answeringMarks({ missed: true, pressed: [0, 2, 7], start: [0, 4, 7], target: [0, 3, 7] }),
    ).toStrictEqual(
      new Map([
        [60, "kept"],
        [62, "wrong"],
        [67, "kept"],
      ]),
    );

    expect(checkedMarks({ expected: [0, 3, 7], pressed: [0, 2, 7] })).toStrictEqual(
      new Map([
        [63, "missed"],
        [60, "correct"],
        [62, "wrong"],
        [67, "correct"],
      ]),
    );
  });
});

describe("guitar shapes for the keys", () => {
  it("voices a chord from its root and reads the shape back", () => {
    const shape = voicingFor([0, 3, 7]);

    expect(shape).toStrictEqual([null, 3, 1, 0, 1, 3]);
    expect(voicingPitches(shape ?? [])).toStrictEqual([0, 3, 7]);
    expect(voicingFor([])).toBeNull();
  });
});
