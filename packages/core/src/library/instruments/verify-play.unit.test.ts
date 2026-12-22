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
import { scorePlay } from "./score-play";
import { tuneSteps } from "./tune-steps";
import { tunes } from "./tunes";
import { verifyPlay, verifyPlayOn } from "./verify-play";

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
  it("puts each instrument's hands where its teachers do", () => {
    expect(position("guitar", "C5")).toStrictEqual({
      midi: 60,
      position: {
        kind: "frets",
        strings: [null, null, null, null, { finger: 1, fret: 1, midi: 60 }, null],
      },
    });

    expect(position("violin", "E5")).toMatchObject({
      position: { finger: null, fret: 0, string: 3 },
    });

    expect(position("violin", "C#5")).toMatchObject({
      position: { finger: 2, fret: 4, string: 2 },
    });

    expect(position("piano", "E4")).toMatchObject({
      position: { keys: [{ finger: 3, hand: "right", midi: 64 }] },
    });

    expect(position("piano", "E3")).toMatchObject({
      position: { keys: [{ finger: 3, hand: "left", midi: 52 }] },
    });

    expect(position("trumpet", "D4")).toMatchObject({
      midi: 60,
      position: { partial: 3, pressed: [1, 3] },
    });

    expect(position("trombone", "C4")).toMatchObject({ position: { partial: 5, position: 3 } });

    expect(position("flute", "B4")).toMatchObject({
      position: { closed: ["thumb", "left1", "e-flat"] },
    });

    expect(position("voice", "G4")).toMatchObject({ position: { degree: 5, semitones: -5 } });
  });

  it("writes notation in the key, with bars, beams and only the accidentals it needs", () => {
    const abc = (name: keyof typeof sets) => scorePlay(fields(name))?.parts.at(-1)?.abc;

    expect(abc("onTheBeat")).toBe(
      "X:1\nM:4/4\nL:1/8\nK:C\ne2 e2 f2 g2 | g2 f2 e2 d2 | c2 c2 d2 e2 | e3d d4 |]",
    );

    expect(abc("violin")).toBe("X:1\nM:4/4\nL:1/8\nK:A\nA2 c2 d2 | e8 | z2 A2 c2 d2 | e8 |]");
    expect(abc("trombone")).toBe("X:1\nM:4/4\nL:1/8\nK:Bb clef=bass\nB,2 C2 D4 |]");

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
  const ode = tunes.find((tune) => tune.id === "ode-to-joy");

  function written(tonality: string, octave: number) {
    return (ode ? tuneSteps({ octave, tonality, tune: ode }) : []).map(({ beats, sound }) =>
      sound.kind === "note" ? `${sound.note}:${beats}` : `z:${beats}`,
    );
  }

  it("writes a tune in the key an instrument plays it in", () => {
    const played = fields("onTheBeat").parts[0]?.steps;

    expect(ode && tuneSteps({ octave: 5, tonality: "C", tune: ode })).toStrictEqual(played);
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

      return messages(verifyPlayOn({ ...guitar, chords }, set));
    }

    expect(verifyPlayOn(guitar, set)).toStrictEqual([]);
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
    expect(messages(verifyPlay(oneNote("guitar", "F5")))).toBe("");

    const taught = { chords: [], notes: ["E5", "D5", "C5"] };

    expect(messages(verifyPlay(oneNote("guitar", "F5"), taught))).toContain("hasn't been taught");
    expect(messages(verifyPlay(fields("guitar"), taught))).toContain("E minor hasn't been taught");
  });

  it("refuses an instrument without positions", () => {
    expect(messages(verifyPlay(oneNote("bassoon", "C3")))).toContain("no positions yet");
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

    expect(read({ ...byEar, parts: [first, { ...second, key: "other/part" }] })).toMatchObject({
      valid: false,
    });
  });

  it("stays out of what writers are offered", () => {
    expect(listPlannerTemplates().map((template) => template.id)).not.toContain("play");
  });
});
