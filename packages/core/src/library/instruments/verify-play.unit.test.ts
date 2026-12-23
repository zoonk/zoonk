import {
  activityContentFixtures,
  engineModeFixtures,
  playedAnswers,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { activityAnswerSchema } from "../activities/activity-answer-schema";
import { getActivityTemplate } from "../activities/activity-templates";
import { validateActivity } from "../activities/validate-activity";
import { listPlannerTemplates } from "../activities/writer-templates";
import { type FrettedInstrument } from "./contract";
import { findInstrument } from "./find-instrument";
import { type PlayFields, partSkillKey, playFieldsSchema } from "./play-contract";
import { scorePlay, scorePlayOn } from "./score-play";
import { tuneSteps } from "./tune-steps";
import { findTune } from "./tunes";
import { verifyPlay } from "./verify-play";

const sets = { guitar: activityContentFixtures.play, ...engineModeFixtures.play };

function fields(name: keyof typeof sets): PlayFields {
  return playFieldsSchema.parse(sets[name].fields);
}

function oneNote(instrument: PlayFields["instrument"], note: string): PlayFields {
  const base = {
    beatsPerBar: 4,
    key: "first/note",
    pace: "free",
    tempo: 60,
    times: 1,
    tonality: "C",
    view: "blocks",
  } as const;

  return { instrument, parts: [{ ...base, steps: [{ beats: 1, sound: { kind: "note", note } }] }] };
}

function position(instrument: PlayFields["instrument"], note: string) {
  const step = scorePlay(oneNote(instrument, note))?.parts[0]?.steps[0];
  return step?.kind === "note" ? { midi: step.midi, position: step.position } : null;
}

function messages(issues: readonly { message: string }[]): string {
  return issues.map((issue) => issue.message).join("; ");
}

describe(scorePlay, () => {
  /** Published positions, never worked out from the rows: a wrong tuning or transposition shows here alone. */
  it.each<[PlayFields["instrument"], string, number, object]>([
    ["accordion", "E4", 64, { keys: [{ finger: 3, hand: "right" }] }],
    ["altoSax", "G4", 58, { closed: ["left1", "left2", "left3"] }],
    ["bassGuitar", "C3", 36, { strings: [null, { finger: 3, fret: 3 }, null, null] }],
    ["bassoon", "C3", 48, { closed: ["whisper", "left1", "left2", "left3"] }],
    ["cello", "F#3", 54, { finger: 3, fret: 4, string: 2 }],
    ["clarinet", "C4", 58, { closed: ["thumb", "left1", "left2", "left3"] }],
    ["doubleBass", "F#3", 42, { finger: 4, fret: 4, string: 2 }],
    ["flute", "B4", 71, { closed: ["thumb", "left1", "e-flat"] }],
    ["frenchHorn", "A4", 62, { partial: 8, pressed: [1, 2] }],
    ["guitar", "C5", 60, { strings: [null, null, null, null, { finger: 1, fret: 1 }, null] }],
    ["mandolin", "C5", 72, { strings: [null, null, { finger: 2, fret: 3 }, null] }],
    ["oboe", "C5", 72, { closed: ["left1", "right1"] }],
    ["piano", "E3", 52, { keys: [{ finger: 3, hand: "left" }] }],
    ["piano", "G3", 55, { keys: [{ finger: 4, hand: "left" }] }],
    ["piccolo", "G4", 79, { closed: ["thumb", "left1", "left2", "left3", "e-flat"] }],
    ["sopranoSax", "B4", 69, { closed: ["left1"] }],
    ["tenorSax", "C5", 58, { closed: ["left2"] }],
    ["trombone", "C3", 48, { partial: 3, position: 6 }],
    ["trumpet", "D4", 60, { partial: 3, pressed: [1, 3] }],
    ["tuba", "C2", 36, { partial: 3, pressed: [1, 3] }],
    ["ukulele", "G4", 67, { strings: [null, null, { finger: 3, fret: 3 }, null] }],
    ["viola", "C5", 72, { finger: 2, fret: 3, string: 3 }],
    ["violin", "C#5", 73, { finger: 2, fret: 4, string: 2 }],
    ["voice", "G4", 67, { degree: 5, semitones: 7 }],
  ])("puts the hands on the %s where its teachers do", (instrument, note, midi, hands) => {
    expect(position(instrument, note)).toMatchObject({ midi, position: hands });
  });

  it("names no finger once a tune reaches past the hand, so none runs out", () => {
    const set = oneNote("accordion", "G4");
    const [part] = set.parts;

    const steps = ["G4", "A4"].map((note) => ({
      beats: 1,
      sound: { kind: "note" as const, note },
    }));

    const score = part && scorePlay({ ...set, parts: [{ ...part, steps }] });

    expect(position("accordion", "G4")?.position).toMatchObject({ keys: [{ finger: 5 }] });

    expect(
      score?.parts[0]?.steps.map((step) => step.kind === "note" && step.position),
    ).toMatchObject([{ keys: [{ finger: null }] }, { keys: [{ finger: null }] }]);
  });

  it("writes notation in the key, with bars, beams and only the accidentals it needs", () => {
    const abc = (name: keyof typeof sets) => scorePlay(fields(name))?.parts.at(-1)?.abc;

    expect(abc("onTheBeat")).toBe(
      "X:1\nM:4/4\nL:1/8\nK:G\nB2 B2 c2 d2 | d2 c2 B2 A2 | G2 G2 A2 B2 | B3A A4 |]",
    );

    expect(abc("violin")).toBe("X:1\nM:4/4\nL:1/8\nK:D\nD2 F2 G2 | A8 | z2 D2 F2 G2 | A8 |]");
    expect(abc("trombone")).toBe("X:1\nM:4/4\nL:1/8\nK:Bb clef=bass\nB,,2 C,2 D,4 |]");

    expect(scorePlay(fields("guitar"))?.parts.map((part) => part.abc)).toStrictEqual([
      null,
      null,
      null,
    ]);
  });

  it("restores a letter the bar altered, in any octave", () => {
    const set = oneNote("piano", "F4");
    const [part] = set.parts;

    const steps = ["F#4", "F#4", "F4", "F3"].map((note) => ({
      beats: 1,
      sound: { kind: "note" as const, note },
    }));

    const parts = part ? [{ ...part, steps, view: "notation" as const }] : [];

    expect(scorePlay({ ...set, parts })?.parts[0]?.abc).toContain("^F2 F2 =F2 =F,2 |]");
  });

  it("listens for the notes a chord's shape sounds, spelled as the chord spells them", () => {
    expect(scorePlay(fields("guitar"))?.parts[2]?.steps[1]).toMatchObject({
      midis: [50, 57, 62, 66],
      pitchClasses: [2, 6, 9],
      written: ["D4", "A4", "D5", "F#5"],
    });

    expect(scorePlay(fields("piano"))?.parts[1]?.steps[1]).toMatchObject({
      pitchClasses: [5, 7, 11],
      written: ["B2", "F3", "G3"],
    });
  });
});

describe(tuneSteps, () => {
  const { first } = findTune("ode-to-joy");

  function written(tonality: string, octave: number) {
    return tuneSteps({ octave, steps: first, tonality }).map(({ beats, sound }) =>
      sound.kind === "note" ? `${sound.note}:${beats}` : `z:${beats}`,
    );
  }

  it("writes a tune in the key an instrument plays it in", () => {
    const played = fields("onTheBeat").parts[0]?.steps;

    expect(tuneSteps({ octave: 4, steps: first, tonality: "G" })).toStrictEqual(played);
    expect(written("D", 4).slice(0, 4)).toStrictEqual(["F#4:1", "F#4:1", "G4:1", "A4:1"]);
    expect(written("Bb", 3).slice(0, 4)).toStrictEqual(["D4:1", "D4:1", "Eb4:1", "F4:1"]);
  });
});

describe(verifyPlay, () => {
  it.each(Object.keys(sets) as (keyof typeof sets)[])("accepts the %s set", (name) => {
    expect(validateActivity(sets[name])).toMatchObject({ ok: true });
  });

  it("refuses a chord shape a hand can't hold or that sounds another chord", () => {
    const guitar = findInstrument("guitar") as FrettedInstrument;
    const set = fields("guitar");

    function withEminor(shape: Partial<FrettedInstrument["chords"][number]>) {
      const chords = guitar.chords.map((chord) =>
        chord.root === "E" ? { ...chord, ...shape } : chord,
      );

      return messages(scorePlayOn({ ...guitar, chords }, set).problems);
    }

    expect(verifyPlay(set)).toStrictEqual([]);
    expect(withEminor({ frets: [0, 2, 2, 1, 0, 0] })).toContain("doesn't sound the chord");
    expect(withEminor({ fingers: [null, 2, null, null, null, null] })).toContain("no finger");

    expect(
      withEminor({ fingers: [null, 2, 1, null, null, 1], frets: [0, 2, 2, 0, 0, 7] }),
    ).toContain("one finger two frets");

    expect(
      withEminor({ fingers: [null, 1, 1, null, null, 4], frets: [0, 2, 2, 0, 0, 7] }),
    ).toContain("past four frets");
  });

  it("refuses a note out of range, without a position or not taught yet", () => {
    expect(messages(verifyPlay(oneNote("trumpet", "C3")))).toContain("outside the trumpet's range");
    expect(messages(verifyPlay(oneNote("flute", "C#5")))).toContain("no position for C#5");
    expect(messages(verifyPlay(oneNote("guitar", "C5")))).toBe("");

    const taught = { chords: [], notes: ["B4", "A4", "G4"] };

    expect(messages(verifyPlay(oneNote("guitar", "C5"), taught))).toContain("hasn't been taught");
    expect(messages(verifyPlay(fields("guitar"), taught))).toContain("E minor hasn't been taught");
  });

  it("gives each part's key one skill, whatever set it comes back in", () => {
    const keys = Object.keys(sets).flatMap((name) =>
      fields(name as keyof typeof sets).parts.map((part) => part.key),
    );

    expect(partSkillKey("em-d/change")).toBe("em-d");
    expect(keys.every((key) => /^[a-z\d-]+$/u.test(partSkillKey(key)))).toBe(true);

    const [part] = fields("guitar").parts;
    const unowned = { instrument: "guitar", parts: [{ ...part, key: "em-d" }] };

    expect(playFieldsSchema.safeParse(unowned).success).toBe(false);
  });
});

function read(answer: unknown) {
  return getActivityTemplate("play")?.readAnswer(
    activityContentFixtures.play.fields,
    activityAnswerSchema.parse(answer),
  );
}

describe("a played set", () => {
  it("is complete by ear, after switching and in Play along", () => {
    for (const answer of Object.values(playedAnswers)) {
      expect(read(answer)).toMatchObject({ complete: true, valid: true });
    }
  });

  it("is open until every part was played, and takes no part of another set", () => {
    const { byEar } = playedAnswers;
    const [first, second] = byEar.parts;

    expect(read({ ...byEar, parts: [first] })).toMatchObject({ complete: false, valid: true });
    expect(read({ ...byEar, parts: [first, first] })).toMatchObject({ valid: false });

    expect(
      read({ ...byEar, parts: [{ ...first, marks: ["heard"] }, ...byEar.parts.slice(1)] }),
    ).toMatchObject({ complete: false, valid: false });

    expect(read({ ...byEar, parts: [first, { ...second, key: "other/part" }] })).toMatchObject({
      valid: false,
    });
  });

  it("stays out of what writers are offered", () => {
    expect(listPlannerTemplates().map((template) => template.id)).not.toContain("play");
  });
});
