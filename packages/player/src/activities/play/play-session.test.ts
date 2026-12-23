import halfPlayedSets from "@zoonk/core/fixtures/play-work.json";
import { type PlayMark, playFieldsSchema } from "@zoonk/core/library/instruments/play-contract";
import { scorePlay } from "@zoonk/core/library/instruments/score-play";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { type ListenTarget, type ListenerEvent } from "../../listening/listener";
import { type PlayNote } from "./play-context";
import { PLAY_WORK_KEY, readPlayWork } from "./play-progress";
import { partSequence } from "./play-sequence";
import { createPlaySession } from "./play-session";
import { type PlayWork, newPlayWork, toPlayedSet } from "./play-work";
import { stepStates } from "./step-state";

const { play } = activityContentFixtures;
const { play: playModes } = engineModeFixtures;

type Heard = "miss" | "octave" | "right" | "start" | { missing: number[] };

const [firstPart] = playModes.violin.fields.parts;

const heldNotes = {
  instrument: "violin",
  parts: [
    {
      ...firstPart,
      pickup: undefined,
      steps: Array.from({ length: 3 }, () => ({ beats: 4, sound: { kind: "note", note: "A4" } })),
    },
  ],
};

const TICK_MS = 50;
const SECOND = 1000;

/** A set with a clock moved by hand, and an ear that hears what the test says was played. */
function openSet({
  fields = play.fields,
  starts = true,
  tunes = false,
  work,
}: {
  fields?: { instrument: string; parts: unknown[] };
  starts?: boolean;
  tunes?: boolean;
  work?: PlayWork;
} = {}) {
  const score = scorePlay(playFieldsSchema.parse(fields));

  if (!score) {
    throw new Error("The fixture has no score");
  }

  const clock = { at: 0 };
  const shown: PlayNote[][] = [];
  const clicks: number[] = [];
  const ear = { isPaused: false, target: null as ListenTarget | null };

  const session = createPlaySession({
    now: () => clock.at,
    score,
    sound: {
      click: (inMs) => clicks.push(clock.at + inMs),
      play: (notes) => shown.push([...notes]),
      stop: () => null,
    },
    work: work ?? newPlayWork(score),
  });

  function start() {
    session.start({
      ear: {
        pause: () => {
          ear.isPaused = true;
        },
        resume: () => {
          ear.isPaused = false;
        },
        setTarget: (target) => {
          ear.target = target;
        },
      },
      tunes,
    });
  }

  function toEvent(heard: Heard): ListenerEvent {
    const at = clock.at / SECOND;

    if (heard === "start") {
      return { at, kind: "start" };
    }

    if (ear.target?.kind === "chord") {
      const missing = typeof heard === "object" ? heard.missing : [];
      const isRight = heard === "right";
      return { at, foreign: [], heardAt: at, isRight, kind: "chord", missing, sounding: [] };
    }

    const midi = ear.target?.kind === "note" ? ear.target.midi : 0;
    const match = heard === "right" || heard === "octave" ? heard : "other";
    return { at, cents: 0, heardAt: at, kind: "note", match, midi };
  }

  function send(events: ListenerEvent[], midi: number | null = null) {
    session.hear({ events, midi, seconds: clock.at / SECOND });
  }

  function wait(ms: number, midi: number | null = null) {
    const until = clock.at + ms;

    while (clock.at < until) {
      clock.at += TICK_MS;
      session.tick();
      send([], midi);
    }
  }

  if (starts) {
    start();
  }

  return {
    clicks,
    ear,
    hear: (heard: Heard) => {
      wait(SECOND);
      send([toEvent(heard)]);
    },
    part: score.parts[0] ?? { steps: [], times: 1 },
    played: () => toPlayedSet({ parts: score.parts, work: session.read() }),
    read: session.read,
    session,
    shown,
    start,
    /** The listener names the note again, from a start `ms` ago. */
    swell: (ms: number) => {
      const event = toEvent("right");
      send([{ ...event, at: event.at - (ms + SECOND) / SECOND }]);
    },
    wait,
  };
}

function times(count: number, action: () => void) {
  Array.from({ length: count }).forEach(() => action());
}

const PART_STEPS = { chords: 10, notes: 6 };

function runOf(count: number, mark: PlayMark): PlayMark[] {
  return Array.from({ length: count }, () => mark);
}

describe("a hands-free set", () => {
  it("moves on by itself as each thing is played, to the end", () => {
    const set = openSet();

    times(PART_STEPS.notes + PART_STEPS.chords, () => set.hear("right"));

    expect(set.read().stage).toBe("done");
    expect(set.shown).toStrictEqual([]);

    expect(set.played()).toMatchObject({
      listened: true,
      parts: [
        { marks: runOf(6, "heard") },
        { marks: runOf(2, "heard") },
        { marks: runOf(8, "heard") },
      ],
    });
  });

  it("asks for a repeated note to be played again, however the held one swells", () => {
    const set = openSet({ fields: heldNotes });
    set.hear("right");

    set.wait(SECOND);
    set.swell(SECOND);

    expect(set.read().step).toBe(1);

    set.hear("right");

    expect(set.read().step).toBe(2);
  });

  it("counts a note in another octave", () => {
    const set = openSet();

    set.hear("octave");

    expect(set.read().step).toBe(1);
  });

  it("plays the target once after a silence, deaf to itself, then waits and pauses", () => {
    const set = openSet();

    set.wait(8.1 * SECOND);

    expect(set.shown).toHaveLength(1);
    expect(set.ear.isPaused).toBe(true);

    set.wait(2 * SECOND);

    expect(set.ear.isPaused).toBe(false);

    set.wait(100 * SECOND);

    expect(set.shown).toHaveLength(1);
    expect(set.read()).toMatchObject({ stage: "playing", step: 0 });

    set.wait(20 * SECOND);

    expect(set.read().stage).toBe("paused");
  });

  it("goes on after a pause from the step it stopped at", () => {
    const set = openSet();
    set.hear("right");
    set.session.pause();

    set.start();
    set.hear("right");

    expect(set.read()).toMatchObject({ stage: "playing", step: 2 });
  });

  it.each(Object.entries(halfPlayedSets))(
    "goes on with a %s set left on a phone, at the same step",
    (name, { step, work: left }) => {
      const work = readPlayWork({ [PLAY_WORK_KEY]: JSON.stringify(left) });
      const { fields } = { guitar: play, ...playModes }[name as keyof typeof halfPlayedSets];

      expect(work).toStrictEqual(left);

      expect(openSet({ fields, work: work ?? undefined }).read()).toMatchObject({
        part: left.part,
        stage: "playing",
        step,
      });
    },
  );

  it("lets a step pass after enough misses, and says so in the answer", () => {
    const set = openSet();

    times(5, () => set.hear("miss"));

    expect(set.read()).toMatchObject({ hint: { midi: null }, step: 0 });

    set.hear("miss");
    times(PART_STEPS.notes + PART_STEPS.chords - 1, () => set.hear("right"));

    expect(set.read().stage).toBe("done");
    expect(set.played().parts[0]?.marks).toStrictEqual(["helped", ...runOf(5, "heard")]);
  });

  it("plays a part along after two passed in a row, and listens again from the next", () => {
    const set = openSet();

    times(12, () => set.hear("miss"));

    expect(set.read().isAlong).toBe(true);
    expect(set.ear.isPaused).toBe(true);

    set.wait(20 * SECOND);

    expect(set.read()).toMatchObject({ isAlong: false, part: 1, stage: "playing" });
    expect(set.ear.isPaused).toBe(false);

    times(PART_STEPS.chords, () => set.hear("right"));

    expect(set.read().stage).toBe("done");

    expect(set.played()).toMatchObject({
      listened: true,
      parts: [
        { marks: [...runOf(2, "helped"), ...runOf(4, "along")] },
        { marks: runOf(2, "heard") },
        { marks: runOf(8, "heard") },
      ],
    });
  });

  it("plays the whole set along when there is no microphone", () => {
    const set = openSet();
    set.session.pause();

    set.session.start({ ear: null });
    set.wait(120 * SECOND);

    expect(set.read().stage).toBe("done");
    expect(set.shown).toHaveLength(3);
  });

  it("rings the one string that carries a note missing twice, and no string when two share it", () => {
    const set = openSet();
    times(PART_STEPS.notes, () => set.hear("right"));
    const lowG = 55;

    times(3, () => set.hear({ missing: [lowG % 12] }));

    expect(set.read().hint).toStrictEqual({ midi: lowG });

    set.hear("right");
    times(3, () => set.hear({ missing: [4] }));

    expect(set.read().hint).toStrictEqual({ midi: null });
  });
});

describe("a part that keeps time", () => {
  const { fields } = playModes.onTheBeat;
  const beatMs = 750;
  const firstBeat = 1500 + 4 * beatMs;

  it("counts in with the ear closed, then goes on whether or not anything is heard", () => {
    const set = openSet({ fields });

    expect(set.clicks).toHaveLength(4);
    expect(set.ear.isPaused).toBe(true);

    set.wait(firstBeat);

    expect(set.ear.isPaused).toBe(false);

    set.wait(20 * SECOND);

    expect(set.read().stage).toBe("done");
    expect(set.played().parts[0]?.marks).toStrictEqual(runOf(15, "missed"));
  });

  it("names large the same step the strip marks, a note already heard included", () => {
    const set = openSet({ fields });
    set.wait(firstBeat - SECOND);
    set.hear("right");
    set.wait(100);

    const { marks, step } = set.read();

    expect(marks[0]).toStrictEqual(["heard"]);
    expect(step).toBe(0);

    const steps = partSequence(set.part);

    expect(stepStates({ snapshot: set.read(), steps }).slice(0, 2)).toStrictEqual([
      "heard",
      "ahead",
    ]);

    set.wait(beatMs);

    expect(stepStates({ snapshot: set.read(), steps })[set.read().step]).not.toBe("ahead");
  });

  it("counts a note struck again while it rings, and not someone talking", () => {
    const set = openSet({ fields });
    const target = 59;
    set.wait(firstBeat - SECOND);

    set.hear("start");
    set.wait(beatMs / 2, target);
    set.wait(beatMs / 2);
    set.wait(2 * beatMs, target + 1);

    expect(set.read().marks[0]?.slice(0, 2)).toStrictEqual(["heard", "missed"]);
  });

  it("starts the part over after a pause", () => {
    const set = openSet({ fields });
    set.wait(firstBeat + 2 * beatMs);

    set.session.pause();

    expect(set.read()).toMatchObject({ marks: [[]], step: 0 });
  });

  it("starts the part over when the page was reloaded halfway", () => {
    const work: PlayWork = {
      isAlong: false,
      listened: true,
      marks: [["missed", "missed"]],
      part: 0,
      transpose: null,
    };

    expect(openSet({ fields, work }).read()).toMatchObject({ marks: [[]], step: 0 });
  });

  it("keeps what was played when a finished set is opened again", () => {
    const set = openSet({ fields });
    set.wait(60 * SECOND);
    const work = set.read();

    expect(openSet({ fields, starts: false, work }).read()).toMatchObject({
      marks: work.marks,
      stage: "done",
    });
  });
});

describe("before the first note", () => {
  it("tunes string by string, taking neither one that rings on nor a slack one for another", () => {
    const set = openSet({ tunes: true });
    const [lowE, lowA, ...rest] = [40, 45, 50, 55, 59, 64];

    set.wait(SECOND, lowE);

    expect(set.read().tuning).toMatchObject({ cents: null, current: 1 });

    set.wait(SECOND, (lowA ?? 0) - 3);

    expect(set.read().tuning).toMatchObject({ cents: -300, current: 1, direction: "higher" });

    set.wait(SECOND, (lowA ?? 0) + 1 / 5);

    expect(set.read().tuning).toMatchObject({ cents: 20, current: 1, direction: "lower" });

    [lowA, ...rest].forEach((midi) => set.wait(SECOND, midi));

    expect(set.read()).toMatchObject({ stage: "playing", tuning: null });
  });

  it("asks a singer for the notes of their own key", () => {
    const set = openSet({ fields: playModes.voice.fields });

    set.wait(SECOND, 53);

    expect(set.read()).toMatchObject({ stage: "playing", transpose: -7 });
    expect(set.ear.target).toStrictEqual({ kind: "note", midi: 57 });
    expect(set.shown.at(-1)?.[0]?.midis).toStrictEqual([57]);
  });
});
