import { reasonedChoice } from "./activity-checks";

export const musicAnySubjectActivities = {
  keyboardFretboard: {
    check: {
      explanation:
        "Moving the middle note down a half step, from E to E♭, makes the chord minor. C and G stay where they are.",
      kind: "interaction",
    },
    fields: {
      instruments: ["piano", "guitar"],
      start: { kind: "chord", quality: "major", root: "C" },
      target: { kind: "chord", quality: "minor", root: "C" },
    },
    prompt: "Change one note to turn C major into C minor.",
    template: "keyboardFretboard",
  },
  notationPlayer: {
    check: reasonedChoice("Does this melody move mostly by steps or by leaps?", [
      {
        isCorrect: true,
        reason: "Almost every note moves to the one next to it: E to F, F to G.",
        text: "By steps",
      },
      {
        isCorrect: false,
        reason: "A leap skips over notes. Here almost every note sits next to the one before.",
        text: "By leaps",
      },
    ]),
    fields: {
      notation:
        "X:1\nT:Ode to Joy\nC:Beethoven, 1824\nM:4/4\nL:1/4\nK:C\nE E F G | G F E D | C C D E | E3/2 D/2 D2 |]",
      tempo: 80,
      view: "staff",
    },
    prompt: "Follow the notes while the melody plays.",
    template: "notationPlayer",
  },
  rhythmTapper: {
    check: {
      explanation:
        "The son clave is three hits, then two: beat 1, just before beat 2, the and of 2, then the and of 3 and beat 4.",
      kind: "interaction",
    },
    fields: {
      pattern: "x..x..x...x.x...",
      rounds: 2,
      stepsPerBeat: 4,
      tempo: 90,
      toleranceMs: 100,
    },
    prompt: "Tap the son clave, a five-hit Cuban rhythm, over the beat.",
    template: "rhythmTapper",
  },
};
