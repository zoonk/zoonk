/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */

type Sound =
  | { kind: "chord"; quality: string; root: string }
  | { kind: "note"; note: string }
  | { kind: "rest" };

type Step = { beats: number; sound: Sound };

type Part = {
  beatsPerBar: number;
  key: string;
  pace: "beat" | "free";
  pickup?: number;
  steps: Step[];
  tempo: number;
  times: number;
  title?: string;
  tonality: string;
  view: "blocks" | "notation";
};

/** `B4 A4:2 z` is a beat of B4, two of A4 and a beat of rest. */
function notes(line: string): Step[] {
  return line.split(" ").map((item) => {
    const [note = "z", beats = "1"] = item.split(":");

    return {
      beats: Number(beats),
      sound: note === "z" ? { kind: "rest" } : { kind: "note", note },
    };
  });
}

function chord(root: string, quality: string, beats = 4): Step {
  return { beats, sound: { kind: "chord", quality, root } };
}

const base = { beatsPerBar: 4, pace: "free", tempo: 60, times: 1, view: "blocks" } as const;

function playSet({ instrument, parts }: { instrument: string; parts: Part[] }) {
  return {
    check: { explanation: "Slow and steady gets there first.", kind: "explore" },
    fields: { instrument, parts },
    practice: {
      bridge: {
        text: "Take your time. Zoonk waits until it hears you.",
        title: "Put the phone where you can see it",
      },
      hints: [],
    },
    prompt: "Play what you see.",
    template: "play",
  };
}

export const play = playSet({
  instrument: "guitar",
  parts: [
    { ...base, key: "three-notes/down", steps: notes("B4 A4 G4"), times: 2, tonality: "G" },
    { ...base, key: "em/alone", steps: [chord("E", "minor")], times: 2, tonality: "Em" },
    {
      ...base,
      key: "em-d/change",
      steps: [chord("E", "minor"), chord("D", "major")],
      times: 4,
      tonality: "D",
    },
  ],
});

/** One set for each other way of drawing a position, and one that keeps the beat. */
export const playModes = {
  flute: playSet({
    instrument: "flute",
    parts: [
      { ...base, key: "three-notes/down", steps: notes("B4 A4 G4:2"), tonality: "G" },
      { ...base, key: "low-notes/f", steps: notes("G4 F#4 E4 z"), tonality: "G", view: "notation" },
    ],
  }),
  onTheBeat: playSet({
    instrument: "guitar",
    parts: [
      {
        ...base,
        key: "ode-to-joy/tune",
        pace: "beat",
        steps: notes("B4 B4 C5 D5 D5 C5 B4 A4 G4 G4 A4 B4 B4:1.5 A4:0.5 A4:2"),
        tempo: 80,
        title: "Ode to Joy",
        tonality: "G",
        view: "notation",
      },
    ],
  }),
  piano: playSet({
    instrument: "piano",
    parts: [
      { ...base, key: "three-notes/down", steps: notes("E4 D4 C4:2"), tonality: "C" },
      {
        ...base,
        key: "left-hand/change",
        steps: [chord("C", "major"), chord("G", "dominant7")],
        tonality: "C",
      },
    ],
  }),
  trombone: playSet({
    instrument: "trombone",
    parts: [
      {
        ...base,
        key: "three-notes/up",
        pace: "beat",
        steps: notes("Bb2 C3 D3:2"),
        tonality: "Bb",
        view: "notation",
      },
    ],
  }),
  trumpet: playSet({
    instrument: "trumpet",
    parts: [
      {
        ...base,
        key: "three-notes/up",
        steps: notes("C4 D4 E4:2"),
        tonality: "C",
        view: "notation",
      },
    ],
  }),
  violin: playSet({
    instrument: "violin",
    parts: [
      {
        ...base,
        key: "saints/start",
        pickup: 3,
        steps: notes("D4 F#4 G4 A4:4 z D4 F#4 G4 A4:4"),
        title: "When the Saints Go Marching In",
        tonality: "D",
        view: "notation",
      },
    ],
  }),
  voice: playSet({
    instrument: "voice",
    parts: [{ ...base, key: "three-notes/down", steps: notes("E4 D4 C4:2"), tonality: "C" }],
  }),
};

/** `heard 3, helped 1` is three steps heard, then one only help got through. */
function marks(runs: string): string[] {
  return runs.split(", ").flatMap((run) => {
    const [mark = "", times] = run.split(" ");
    return Array.from({ length: Number(times) }, () => mark);
  });
}

/** The answers `play` can get: by ear with some help, switched to Play along partway, and Play along from the start. */
export const playedAnswers = {
  byEar: {
    kind: "played",
    listened: true,
    parts: [
      { key: "three-notes/down", marks: marks("heard 6"), tempo: 60 },
      { key: "em/alone", marks: marks("heard 2"), tempo: 60 },
      { key: "em-d/change", marks: marks("heard 3, helped 2, heard 3"), tempo: 60 },
    ],
  },
  playAlong: {
    kind: "played",
    listened: false,
    parts: [
      { key: "three-notes/down", marks: marks("along 6"), tempo: 60 },
      { key: "em/alone", marks: marks("along 2"), tempo: 60 },
      { key: "em-d/change", marks: marks("along 8"), tempo: 60 },
    ],
  },
  switched: {
    kind: "played",
    listened: true,
    parts: [
      { key: "three-notes/down", marks: marks("heard 6"), tempo: 60 },
      { key: "em/alone", marks: marks("helped 2"), tempo: 60 },
      { key: "em-d/change", marks: marks("helped 2, along 6"), tempo: 60 },
    ],
  },
};
