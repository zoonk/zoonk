import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "../activity-answers";
import { activityContentSchema, getActivityTemplate } from "../activity-templates";
import { validateActivity } from "../validate-activity";
import { estimateDeviceDelay, rhythmTapOffsets, rhythmTapTimes } from "./_utils/music";
import {
  displayChordRoot,
  displayChordSymbol,
  displayNoteName,
  displayStringName,
  displaySungName,
} from "./_utils/note-names";

const fixtures = activityContentFixtures;

function issueCodes(content: unknown): string[] {
  const result = validateActivity(content);
  return result.ok ? [] : result.issues.map((item) => item.code);
}

describe("rhythm timing", () => {
  const clave = { pattern: "x..x..x...x.x...", rounds: 2, stepsPerBeat: 4, tempo: 90 };

  it("places every tap of every round on the grid", () => {
    const times = rhythmTapTimes(clave);

    expect(times).toHaveLength(10);
    expect(times[0]).toBe(0);
    expect(times[5]).toBeCloseTo((16 * 60_000) / 90 / 4);
  });

  it("takes out a steady device delay but not a rhythm moved to other beats", () => {
    expect(
      rhythmTapOffsets({ expectedMs: [0, 500, 1000], tapsMs: [210, 700, 1220] }),
    ).toStrictEqual([0, -10, 10]);

    expect(
      rhythmTapOffsets({ expectedMs: [0, 500], tapsMs: [700, 1200] })?.every(
        (offset) => offset > 100,
      ),
    ).toBe(true);

    expect(rhythmTapOffsets({ expectedMs: [0, 500], tapsMs: [0] })).toBeNull();
  });

  it("takes out a measured device delay, then excuses only a small drift", () => {
    expect(
      rhythmTapOffsets({
        deviceDelayMs: 350,
        expectedMs: [0, 500, 1000],
        tapsMs: [360, 840, 1370],
      }),
    ).toStrictEqual([0, -20, 10]);

    expect(
      rhythmTapOffsets({ deviceDelayMs: 0, expectedMs: [0, 500, 1000], tapsMs: [150, 650, 1150] }),
    ).toStrictEqual([90, 90, 90]);
  });

  it("grades a rhythm by the device's clock, forgiving one steady delay", () => {
    const tapper = activityContentSchema.parse(fixtures.rhythmTapper);
    const expected = rhythmTapTimes(clave);

    const late = expected.map((time) => time + 180);
    const wrongBeats = expected.map((time) => time + 670);
    const oneRushed = expected.map((time, index) => (index === 2 ? time - 150 : time));

    expect(checkActivityAnswer(tapper, { kind: "rhythm", tapTimesMs: late })).toBe(true);
    expect(checkActivityAnswer(tapper, { kind: "rhythm", tapTimesMs: wrongBeats })).toBe(false);
    expect(checkActivityAnswer(tapper, { kind: "rhythm", tapTimesMs: oneRushed })).toBe(false);

    const bluetooth = expected.map((time) => time + 450);

    expect(checkActivityAnswer(tapper, { kind: "rhythm", tapTimesMs: bluetooth })).toBe(false);

    expect(
      checkActivityAnswer(tapper, { deviceDelayMs: 440, kind: "rhythm", tapTimesMs: bluetooth }),
    ).toBe(true);
  });
});

describe(estimateDeviceDelay, () => {
  const clicksMs = [0, 1000, 2000, 3000, 4000, 5000];
  const intervalMs = 1000;

  const tapsAfter = (offsets: readonly number[]) =>
    offsets.map((offset, index) => (clicksMs[index] ?? 0) + offset);

  it("reads a steady delay as the middle of the taps' distances", () => {
    const tapsMs = tapsAfter([240, 260, 250, 230, 270, 250]);

    expect(estimateDeviceDelay({ clicksMs, intervalMs, tapsMs })).toBe(250);
  });

  it("isn't thrown off by a stray tap or taps a little ahead of the click", () => {
    const tapsMs = [...tapsAfter([-20, 10, 0, -10, 20, 0]), 2400];

    expect(estimateDeviceDelay({ clicksMs, intervalMs, tapsMs })).toBe(0);
  });

  it("asks again when too few taps matched a click", () => {
    expect(
      estimateDeviceDelay({ clicksMs, intervalMs, tapsMs: tapsAfter([100, 120, 110]) }),
    ).toBeNull();
  });
});

const changeNotes = (notes: string[]) =>
  activityContentSchema.parse({
    ...fixtures.keyboardFretboard,
    fields: {
      instruments: ["piano"],
      start: { kind: "notes", notes: ["E", "G"] },
      target: { kind: "notes", notes },
    },
  });

describe("keyboard and fretboard", () => {
  it("rejects a start that already is the target", () => {
    const same = {
      ...fixtures.keyboardFretboard,
      fields: {
        ...fixtures.keyboardFretboard.fields,
        start: { kind: "notes", notes: ["G", "Eb", "C", "G"] },
      },
    };

    expect(issueCodes(same)).toContain("missingInteraction");
    expect(issueCodes(fixtures.keyboardFretboard)).toStrictEqual([]);
  });

  it("edits distinct starting pitches as a set and keeps repeats playable", () => {
    expect(issueCodes(changeNotes(["G", "E"]))).toContain("missingInteraction");

    expect(checkActivityAnswer(changeNotes(["G", "F"]), { kind: "notes", notes: ["F", "G"] })).toBe(
      true,
    );

    expect(
      checkActivityAnswer(changeNotes(["G", "F", "G"]), { kind: "notes", notes: ["F", "G"] }),
    ).toBe(false);

    expect(
      checkActivityAnswer(changeNotes(["G", "F", "G"]), { kind: "notes", notes: ["G", "F", "G"] }),
    ).toBe(true);
  });

  it("requires every note of a melody, including repeats, in order", () => {
    const melody = activityContentSchema.parse({
      ...fixtures.keyboardFretboard,
      fields: {
        instruments: ["piano"],
        target: { kind: "notes", notes: ["C4", "D4", "E4", "D4", "C4"] },
      },
    });

    const grade = (notes: string[]) => checkActivityAnswer(melody, { kind: "notes", notes });

    expect(grade(["C", "D", "E", "D", "C"])).toBe(true);
    expect(grade(["C", "D", "E"])).toBe(false);
    expect(grade(["C", "D", "E", "C", "D"])).toBe(false);
  });

  it("grades a sound found by ear by its notes, wherever they're played", () => {
    const fifth = activityContentSchema.parse(engineModeFixtures.keyboardFretboard.byEar);

    expect(getActivityTemplate("keyboardFretboard")?.computeExpected(fifth.fields)).toStrictEqual({
      kind: "pitchClasses",
      pitchClasses: [0, 7],
    });

    expect(checkActivityAnswer(fifth, { kind: "notes", notes: ["C3", "G4"] })).toBe(true);
    expect(checkActivityAnswer(fifth, { kind: "notes", notes: ["G3", "C4"] })).toBe(false);
    expect(checkActivityAnswer(fifth, { kind: "notes", notes: ["C4", "F4"] })).toBe(false);
  });
});

describe("notation player", () => {
  it("rejects notation without a key line before the notes", () => {
    const noKey = structuredClone(fixtures.notationPlayer);
    noKey.fields.notation = "E E F G | G F E D |";

    expect(issueCodes(noKey)).toContain("inconsistentFields");
    expect(issueCodes(fixtures.notationPlayer)).toStrictEqual([]);
  });
});

function names(locale: string, notes: string[]): string[] {
  return notes.map((note) => displayNoteName(note, locale));
}

describe("note and chord names", () => {
  it("names notes on the keys as each language does", () => {
    expect(names("en", ["Eb", "Bb", "F#4"])).toStrictEqual(["E♭", "B♭", "F♯"]);
    expect(names("pt", ["C", "Eb", "F#4"])).toStrictEqual(["Dó", "Mi♭", "Fá♯"]);
    expect(names("ja", ["C", "Eb"])).toStrictEqual(["ド", "ミ♭"]);

    expect(names("de", ["B", "Bb", "C#", "Eb", "Ab", "Db"])).toStrictEqual([
      "H",
      "B",
      "Cis",
      "Es",
      "As",
      "Des",
    ]);
  });

  it("names a chord by the root its language writes", () => {
    expect(displayChordRoot({ locale: "pt", quality: "minor", root: "C" })).toBe("Dó");
    expect(displayChordRoot({ locale: "de", quality: "minor", root: "F#" })).toBe("fis");
    expect(displayChordRoot({ locale: "de", quality: "major", root: "F#" })).toBe("Fis");
    expect(displayChordRoot({ locale: "pl", quality: "minor7", root: "Bb" })).toBe("b");
    expect(displayChordRoot({ locale: "ja", quality: "minor", root: "Eb" })).toBe("E♭");
    expect(displayStringName("A", "ko")).toBe("A");
    expect(displayStringName("A", "pt")).toBe("Lá");
  });

  it("writes a chord's symbol by letter and a sung note by syllable, wherever the learner lives", () => {
    expect(
      ["en", "pt", "ja", "de", "pl"].map((locale) =>
        displayChordSymbol({ locale, quality: "minor", root: "B" }),
      ),
    ).toStrictEqual(["Bm", "Bm", "Bm", "Hm", "Hm"]);

    expect(["en", "de", "pt", "ko"].map((locale) => displaySungName("B4", locale))).toStrictEqual([
      "Ti",
      "Si",
      "Si",
      "시",
    ]);
  });
});
