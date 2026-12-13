import { describe, expect, it } from "vitest";
import { type TraceStep, type TracedValue } from "./program-runs";
import { findTraceMismatch } from "./trace-match";

const watch = ["total", "items", "done"];

function number(value: number): TracedValue {
  return { kind: "number", value };
}

const events: TraceStep[] = [
  { line: 1, read: 0, values: [number(0), null, null] },
  { line: 2, read: 0, values: [number(0), { kind: "text", text: "[ 2, 3 ]" }, null] },
  { line: 3, read: 0, values: [number(2), { kind: "text", text: "[ 2, 3 ]" }, null] },
  { line: 2, read: 0, values: [number(2), { kind: "text", text: "[ 2, 3 ]" }, null] },
  { line: 3, read: 0, values: [number(5), { kind: "text", text: "[ 2, 3 ]" }, null] },
  { line: 4, read: 0, values: [number(5), null, { kind: "boolean", value: true }] },
];

function mismatch(
  trace: { line: number; values: { name: string; value: boolean | number | string }[] }[],
) {
  return findTraceMismatch({ events, reads: trace.map(() => 0), trace, watch });
}

describe(findTraceMismatch, () => {
  it("accepts a trace that skips lines, and uses the printed values", () => {
    expect(
      mismatch([
        { line: 1, values: [{ name: "total", value: 0 }] },
        { line: 2, values: [{ name: "items", value: "[ 2, 3 ]" }] },
        { line: 3, values: [{ name: "total", value: "5" }] },
        { line: 4, values: [{ name: "done", value: "true" }] },
      ]),
    ).toBeNull();
  });

  it("keeps the order the lines ran", () => {
    expect(
      mismatch([
        { line: 4, values: [{ name: "done", value: true }] },
        { line: 1, values: [{ name: "total", value: 0 }] },
      ]),
    ).toStrictEqual({
      index: 1,
      message: "Step 2 is line 1, but running the code, line 1 doesn't run again after step 1",
    });
  });

  it("names the value a step gets wrong and what the run had", () => {
    expect(
      mismatch([
        { line: 1, values: [{ name: "total", value: 0 }] },
        { line: 3, values: [{ name: "total", value: 3 }] },
      ]),
    ).toStrictEqual({
      index: 1,
      message: "Step 2 is line 3 and shows total = 3, but running the code, it's 2 there",
    });
  });

  it("catches a value kept from an earlier step after the run changed it", () => {
    expect(
      mismatch([
        { line: 1, values: [{ name: "total", value: 0 }] },
        { line: 2, values: [{ name: "items", value: "[ 2, 3 ]" }] },
        { line: 3, values: [{ name: "items", value: "[ 2, 3 ]" }] },
      ]),
    ).toStrictEqual({
      index: 2,
      message:
        "Step 3 is line 3 and shows total = 0 (kept from an earlier step, so list its new value here), but running the code, it's 2 there",
    });
  });

  it("counts the input lines the steps read against what the run read", () => {
    const reading: TraceStep[] = [
      { line: 1, read: 1, values: [{ kind: "string", value: "Ana" }] },
      { line: 2, read: 2, values: [{ kind: "string", value: "Ana" }] },
    ];

    const trace = [
      { line: 1, values: [{ name: "name", value: "Ana" }] },
      { line: 2, values: [] },
    ];

    expect(
      findTraceMismatch({ events: reading, reads: [1, 2], trace, watch: ["name"] }),
    ).toBeNull();

    expect(
      findTraceMismatch({ events: reading, reads: [1, 1], trace, watch: ["name"] }),
    ).toStrictEqual({
      index: 1,
      message:
        "Step 2 is line 2, where running the code has read 2 input lines, but the steps up to it read 1 input line: the screen counts one line read for each input() or prompt() call on a listed step, so list every step that reads a line and read one line per call",
    });
  });

  it("lets a kept value stand once its variable is gone", () => {
    expect(
      mismatch([
        { line: 2, values: [{ name: "items", value: "[ 2, 3 ]" }] },
        { line: 4, values: [{ name: "done", value: true }] },
      ]),
    ).toBeNull();
  });
});
