import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import expected from "./fixtures/expected.json";
import { type ListenTarget, type ListenerEvent, createListener } from "./listener";

const WAV = { dataOffset: 44, fullScale: 32_768, rateOffset: 24, sampleBytes: 2 };

function readWav(name: string) {
  const file = readFileSync(new URL(`fixtures/${name}.wav`, import.meta.url));
  const count = (file.length - WAV.dataOffset) / WAV.sampleBytes;

  const samples = Float32Array.from(
    { length: count },
    (_, i) => file.readInt16LE(WAV.dataOffset + i * WAV.sampleBytes) / WAV.fullScale,
  );

  return { sampleRate: file.readUInt32LE(WAV.rateOffset), samples };
}

function answersTo({ sound, target }: { sound: string; target: ListenTarget }) {
  const { sampleRate, samples } = readWav(sound);
  const listener = createListener({ sampleRate });
  listener.setTarget(target);
  return listener.push(samples);
}

function verdict(event: ListenerEvent) {
  if (event.kind === "chord") {
    const { foreign, isRight, missing } = event;
    return { foreign, isRight, missing };
  }

  return event.kind === "note" ? { match: event.match, midi: event.midi } : null;
}

const A3 = 57;

describe("listening to an instrument", () => {
  it.each(expected.chords)("$sound asked for $asked", ({ asked, sound, verdicts }) => {
    const answers = answersTo({ sound, target: { kind: "chord", pitchClasses: asked } });

    expect(answers.map((event) => verdict(event)).filter(Boolean)).toStrictEqual(verdicts);
  });

  it.each(expected.notes)("$sound asked for $asked", ({ asked, cents, sound, verdicts }) => {
    const answers = answersTo({ sound, target: { kind: "note", midi: asked } });
    const first = answers.find((event) => event.kind === "note");

    expect(answers.map((event) => verdict(event)).filter(Boolean)).toStrictEqual(verdicts);
    expect(Math.abs((first?.cents ?? 0) - cents)).toBeLessThanOrEqual(expected.withinCents);
  });

  it("times each strum", () => {
    const answers = answersTo({ sound: "guitar-g-then-d", target: { kind: "note", midi: A3 } });
    const starts = answers.filter((event) => event.kind === "start").map((event) => event.at);

    expect(starts).toHaveLength(expected.strumSeconds.length);

    starts.forEach((at, index) => {
      const off = Math.abs(at - (expected.strumSeconds[index] ?? 0));

      expect(off).toBeLessThanOrEqual(expected.withinSeconds);
    });
  });

  it("never credits a sound the app is making, even while it rings on", () => {
    const { sampleRate, samples } = readWav("piano-a3");
    const listener = createListener({ sampleRate });
    const half = Math.floor(samples.length / 2);
    listener.setTarget({ kind: "note", midi: A3 });
    listener.pause();
    const whilePlaying = listener.push(samples.subarray(0, half));
    listener.resume();

    expect([...whilePlaying, ...listener.push(samples.subarray(half))]).toStrictEqual([]);
  });

  it("never credits a note still ringing from the question before", () => {
    const { sampleRate, samples } = readWav("piano-a3");
    const listener = createListener({ sampleRate });
    const half = Math.floor(samples.length / 2);
    listener.setTarget({ kind: "note", midi: A3 + 1 });
    listener.push(samples.subarray(0, half));
    listener.setTarget({ kind: "note", midi: A3 });

    expect(listener.push(samples.subarray(half))).toStrictEqual([]);
  });

  it("stays quiet in a silent room", () => {
    const listener = createListener({ sampleRate: 48_000 });
    listener.setTarget({ kind: "note", midi: A3 });

    expect(listener.push(new Float32Array(48_000))).toStrictEqual([]);
  });
});
