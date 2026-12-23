import { playFieldsSchema } from "@zoonk/core/library/instruments/play-contract";
import { scorePlay } from "@zoonk/core/library/instruments/score-play";
import { describe, expect, it } from "vitest";
import { readListeningFixture } from "../../_test-utils/read-listening-fixture";
import { createListener } from "../../listening/listener";
import { createPlaySession } from "./play-session";
import { newPlayWork } from "./play-work";

const { sampleRate, samples: chord } = readListeningFixture("guitar-c-chord-48khz");
/** Where the recorded C chord is struck. */
const STRUCK_MS = 60;
const CHUNK = 1024;
const MS = 1000;
const TAIL_MS = 1500;

const cMajor = { kind: "chord", quality: "major", root: "C" };
const aMinor = { kind: "chord", quality: "minor", root: "A" };

/** Two strums to a beat, then a rest: the least time a chord has to be judged in. */
const strums = [1, 0.5, 0.5, 1, 1].map((beats, index) => ({ beats, isRest: index === 4 }));

/** Plays the recorded C chord on every strum of the part, `offsets` ms away from its beat in turn. */
function hearStrums({ asked, offsets }: { asked: object; offsets: readonly number[] }) {
  const part = {
    beatsPerBar: 4,
    key: "strum-twice/change",
    pace: "beat",
    steps: strums.map(({ beats, isRest }) => ({ beats, sound: isRest ? { kind: "rest" } : asked })),
    tempo: 50,
    times: 2,
    tonality: "C",
    view: "blocks",
  };

  const score = scorePlay(playFieldsSchema.parse({ instrument: "ukulele", parts: [part] }));

  if (!score) {
    throw new Error("The part has no score");
  }

  const clock = { at: 0 };
  const listener = createListener({ sampleRate });

  const session = createPlaySession({
    now: () => clock.at,
    score,
    sound: { click: () => null, play: () => null, stop: () => null },
    work: newPlayWork(score),
  });

  session.start({ ear: listener });
  const { endsAt = 0, starts = [] } = session.read().timeline ?? {};
  const input = new Float32Array(Math.ceil(((endsAt + TAIL_MS) * sampleRate) / MS));

  starts.forEach((start, index) => {
    if (!strums[index % strums.length]?.isRest) {
      const at = start + (offsets[index % offsets.length] ?? 0) - STRUCK_MS;
      input.set(chord, Math.round((at * sampleRate) / MS));
    }
  });

  for (let from = 0; from < input.length; from += CHUNK) {
    clock.at = ((from + CHUNK) * MS) / sampleRate;
    const events = listener.push(input.subarray(from, from + CHUNK));
    session.hear({ events, ...listener.reading() });
    session.tick();
  }

  const [marks = []] = session.read().marks;
  const sounds = marks.filter((mark) => mark !== "rest");
  return sounds.filter((mark) => mark === "heard").length / sounds.length;
}

describe("strumming in time", () => {
  it.each([
    { offsets: [0], when: "on the beat" },
    { offsets: [-40], when: "early" },
    { offsets: [150], when: "late" },
    { offsets: [-90, 110, -30, 140, 60], when: "unevenly" },
  ])("hears every chord strummed $when", ({ offsets }) => {
    expect(hearStrums({ asked: cMajor, offsets })).toBe(1);
  });

  it("doesn't take another chord for the one asked", () => {
    expect(hearStrums({ asked: aMinor, offsets: [0] })).toBe(0);
  });
});
