import { programInputFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import {
  blockingPause,
  firstStep,
  tracerAnswer,
  upcomingPause,
  watchedValues,
} from "./tracer-steps";

const trace = [
  {
    line: 1,
    values: [
      { name: "lo", value: 0 },
      { name: "hi", value: 7 },
    ],
  },
  {
    line: 3,
    values: [
      { name: "lo", value: 0 },
      { name: "mid", value: 3 },
    ],
  },
  {
    line: 3,
    values: [
      { name: "lo", value: 4 },
      { name: "mid", value: 5 },
    ],
  },
  {
    line: 3,
    values: [
      { name: "lo", value: 6 },
      { name: "mid", value: 6 },
    ],
  },
];

describe(watchedValues, () => {
  it("carries a value forward until a step changes it, and marks the change", () => {
    expect(watchedValues({ step: 2, trace, watch: ["lo", "hi", "mid"] })).toStrictEqual([
      { changed: true, name: "lo", previous: "0", value: "4" },
      { changed: false, name: "hi", previous: "7", value: "7" },
      { changed: true, name: "mid", previous: "3", value: "5" },
    ]);
  });
});

describe(blockingPause, () => {
  const pauses = [{ step: 3 }];

  it("stops stepping into a paused step until there's a prediction", () => {
    expect(blockingPause({ pauses, predictions: {}, step: 2 })).toStrictEqual({
      index: 0,
      pause: { step: 3 },
    });

    expect(blockingPause({ pauses, predictions: { 0: "b" }, step: 2 })).toBeNull();
    expect(blockingPause({ pauses, predictions: {}, step: 1 })).toBeNull();
  });
});

describe(upcomingPause, () => {
  const pauses = [{ step: 3 }, { step: 3 }];

  it("asks each pause on the next step in turn, then shows the first again", () => {
    expect(upcomingPause({ pauses, predictions: {}, step: 2 })?.index).toBe(0);
    expect(upcomingPause({ pauses, predictions: { 0: "b" }, step: 2 })?.index).toBe(1);
    expect(upcomingPause({ pauses, predictions: { 0: "b", 1: "c" }, step: 2 })?.index).toBe(0);
  });
});

describe(firstStep, () => {
  const program = { code: "lo = 0\nhi = 7", language: "python" as const, trace };

  it("starts before the first line when the first line itself is a pause", () => {
    expect(firstStep({ ...program, pauses: [{ step: 3 }] })).toBe(0);
    expect(firstStep({ ...program, pauses: [{ step: 0 }] })).toBe(-1);
  });

  it("starts before the first line when that line reads input, so the read shows", () => {
    const fields = { ...programInputFixtures.codeTracer.fields, language: "python" as const };

    expect(firstStep(fields)).toBe(-1);
    expect(firstStep({ ...fields, input: [] })).toBe(0);

    expect(
      firstStep({ ...fields, code: `size = 2\n${fields.code}`, trace: [{ line: 1, values: [] }] }),
    ).toBe(0);
  });
});

describe(tracerAnswer, () => {
  it("answers once every pause has a prediction", () => {
    expect(tracerAnswer([{ step: 1 }, { step: 3 }], { 0: "a" })).toBeNull();

    expect(tracerAnswer([{ step: 1 }, { step: 3 }], { 0: "a", 1: "c" })).toStrictEqual({
      kind: "assignment",
      pairs: { 0: "a", 1: "c" },
    });
  });
});
