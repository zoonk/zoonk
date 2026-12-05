import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type CaptureElement } from "./alignment-capture.mts";
import { element, fixtureCapture } from "./alignment-fixtures.mts";
import { evaluateCapture } from "./alignment.mts";

/**
 * A bottom bar at 700 whose note's box starts at 640 (its line) with its first line `above` lower,
 * and whose buttons start `below` under the note's box.
 */
function bar(above: number, below: number) {
  return fixtureCapture([
    element({
      bounds: [0, 700, 390, 100],
      group: null,
      id: "bar",
      part: "group",
      piece: "bottom-bar",
    }),
    element({
      bounds: [16, 640, 358, 60],
      firstLine: [16, 640 + above, 300, 20],
      group: "bar",
      id: "note",
      ink: [16, 644 + above, 300, 14],
      lines: 1,
      name: '"Start free, no account needed."',
      part: "note",
      piece: "bottom-bar",
      row: null,
    }),
    element({
      bounds: [16, 700 + below, 358, 48],
      group: "bar",
      id: "buttons",
      ink: [16, 700 + below, 358, 48],
      part: "end",
      piece: "bottom-bar",
      row: null,
    }),
  ]);
}

/** A note whose words render nothing: only its 16 px of top padding, over the bar. */
const EMPTY_NOTE = {
  bounds: [0, 684, 390, 16],
  ink: null,
  name: "<div>",
  part: "note",
} satisfies Pick<CaptureElement, "bounds" | "ink" | "name" | "part">;

/**
 * The same bar showing a verdict: the bar's top edge, where the verdict's line starts, is `below`
 * under the note's one line, which sits 16 under the note's line at 640.
 */
function overBand(below: number) {
  const capture = bar(16, 120);

  return {
    ...capture,
    elements: [
      ...capture.elements.map((item) => {
        if (item.id === "note") {
          return element({
            ...item,
            bounds: [16, 640, 358, 36 + below],
            ink: [16, 660, 300, 12],
            lines: 1,
          });
        }

        return item.id === "bar"
          ? element({ ...item, bounds: [0, 676 + below, 390, 124 - below] })
          : item;
      }),
      element({
        bounds: [0, 676 + below, 390, 100],
        group: "bar",
        id: "band",
        ink: [0, 676 + below, 390, 100],
        part: "band",
        piece: "bottom-bar",
        row: null,
      }),
    ],
  };
}

function room(capture: ReturnType<typeof bar>) {
  return evaluateCapture(capture)
    .filter((finding) => finding.rule === "room")
    .map((finding) => finding.detail);
}

describe("a bottom bar's note sits as far from its line as its buttons sit from it", () => {
  it("passes a note with the same room above and below", () => {
    assert.deepEqual(room(bar(16, 16)), []);
  });

  it("fails a note that hugs its line and floats from its buttons (#2)", () => {
    assert.deepEqual(room(bar(8, 16)), [
      '"Start free, no account needed." has 8 above it and 16 below it',
    ]);
  });

  it("measures from its line to the top of what it draws, a button beside its words included", () => {
    const capture = bar(16, 16);

    // The mock's retry note: a 30 px outline button 16 under the line and 16 over the buttons, its
    // words centered on it.
    const withButton = {
      ...capture,
      elements: capture.elements.map((item) =>
        item.id === "note"
          ? element({
              ...item,
              bounds: [0, 654, 390, 46],
              firstLine: [16, 676, 347, 18],
              ink: [16, 670, 358, 30],
            })
          : item,
      ),
    };

    assert.deepEqual(room(withButton), []);
  });

  it("fails a note that draws nothing and still holds its room over the bar (the course start)", () => {
    const capture = bar(16, 16);

    const empty = {
      ...capture,
      elements: capture.elements.map((item) =>
        item.id === "note"
          ? element({ ...EMPTY_NOTE, group: "bar", id: "note", piece: "bottom-bar" })
          : item,
      ),
    };

    assert.deepEqual(
      evaluateCapture(empty)
        .filter((finding) => finding.rule === "room")
        .map((finding) => `${finding.level} ${finding.detail}`),
      ["fail <div> draws nothing and holds 16 over the bar"],
    );
  });

  it("measures a note over a verdict's band to the bar's top edge, under its last line", () => {
    assert.deepEqual(room(overBand(16)), []);

    assert.deepEqual(room(overBand(0)), [
      '"Start free, no account needed." has 16 above it and 0 below it',
    ]);
  });
});
