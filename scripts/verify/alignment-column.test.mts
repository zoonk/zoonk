import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type Capture } from "./alignment-capture.mts";
import { element, fixtureCapture } from "./alignment-fixtures.mts";
import { evaluateCapture } from "./alignment.mts";

/** A box at `x` and `width` on a phone whose column runs 16 to 374 in a 390-wide frame. */
function fill(
  kind: "box" | "hairline" | "highlight" | "picture" | "tab",
  x: number,
  width: number,
) {
  return fixtureCapture([
    element({
      bounds: [x, 100, width, kind === "hairline" ? 1 : 44],
      column: [16, 374],
      frame: [0, 390],
      group: null,
      id: "f",
      kind,
      part: "fill",
      piece: "page",
    }),
  ]);
}

/** Top-level groups, each `[x, y, width]`, in a phone column running 16 to 374. */
function groups(...boxes: [number, number, number][]) {
  return fixtureCapture(
    boxes.map(([x, y, width], index) =>
      element({
        bounds: [x, y, width, 88],
        column: [16, 374],
        frame: [0, 390],
        group: null,
        id: `g${index}`,
        name: `"list ${index}"`,
        part: "group",
        piece: "list-group",
      }),
    ),
  );
}

/** A page's text at `x` and `width` in a phone column running 20 to 400, as iOS writes a hero title. */
function text(x: number, width: number, ink?: [number, number, number, number]) {
  return fixtureCapture([
    element({
      bounds: [x, 120, width, 68],
      column: [20, 400],
      group: null,
      id: "block0",
      ink: ink ?? null,
      part: "text",
      piece: "page",
      text: "Learn Spanish for travel",
      textRole: "title",
    }),
  ]);
}

/** A highlighted row's fill at 2x text. */
function scaled(x: number, width: number) {
  const capture = fill("highlight", x, width);
  return { ...capture, configuration: { ...capture.configuration, textScale: 2 } };
}

function columnMisses(capture: Capture, rule = "column") {
  return evaluateCapture(capture)
    .filter((finding) => finding.rule === rule)
    .map((finding) => finding.detail);
}

describe("the page's column (craft E7)", () => {
  it("lets a highlighted row pass by 10 on each side, and nothing more or uneven", () => {
    assert.deepEqual(columnMisses(fill("highlight", 6, 378)), []);
    assert.equal(columnMisses(fill("highlight", 4, 382)).length, 1);
    assert.equal(columnMisses(fill("highlight", 6, 370)).length, 1);
  });

  it("scales the kit's 10 with the text, since every length is in rem: 20 at 2x text", () => {
    assert.deepEqual(columnMisses(scaled(-4, 398)), []);
    assert.equal(columnMisses(scaled(-14, 418)).length, 1);
  });

  it("lets the current tab's fill pass by the same 10, on the side it reaches (craft's deliberate choice)", () => {
    assert.deepEqual(columnMisses(fill("tab", 6, 80)), []);
    assert.equal(columnMisses(fill("tab", 2, 80)).length, 1);
  });

  it("lets a row's hairline pass by the kit's 10 on both sides, as its row does (craft E7)", () => {
    assert.deepEqual(columnMisses(fill("hairline", 6, 378)), []);
    assert.equal(columnMisses(fill("hairline", 6, 370)).length, 1);
  });

  it("lets a hairline or a picture pass only across the frame's whole room, and never a box", () => {
    assert.deepEqual(columnMisses(fill("hairline", 0, 390)), []);
    assert.deepEqual(columnMisses(fill("picture", 0, 390)), []);
    assert.equal(columnMisses(fill("hairline", 2, 386)).length, 1);
    assert.equal(columnMisses(fill("box", 6, 378)).length, 1);
  });

  it("fails a list or a strip that stops short of its column, alone in its band (#13, #14)", () => {
    assert.deepEqual(columnMisses(groups([16, 0, 358])), []);

    assert.deepEqual(columnMisses(groups([16, 0, 175])), [
      '"list 0" starts on it and ends 183 short of it',
    ]);

    assert.deepEqual(columnMisses(groups([20.3, 0, 310.7])), [
      '"list 0" starts 4.3 inside it and ends 43 short of it',
    ]);
  });

  it("does not require an inline bottom bar's action to span its column", () => {
    const [group] = groups([16, 0, 175]).elements;
    assert.ok(group);
    const inlineBar = { ...group, piece: "bottom-bar", pinnedIn: "pinned.0" };

    assert.deepEqual(columnMisses(fixtureCapture([inlineBar])), []);
    assert.equal(columnMisses(fixtureCapture([inlineBar, { ...group, id: "list" }])).length, 1);
  });

  it("passes a list set in from the start that reaches the end, beside a rail or a grid's cell", () => {
    assert.deepEqual(columnMisses(groups([44, 0, 330])), []);
  });

  it("judges lists side by side as one band, so two halves of the column pass", () => {
    assert.deepEqual(columnMisses(groups([16, 0, 169], [205, 20, 169])), []);
    // Apart, the left half stops short (#13); the right half reaches the end.
    assert.equal(columnMisses(groups([16, 0, 169], [205, 200, 169])).length, 1);
  });

  it("fails a title that leaves its column on either side, and says by how much (#3958)", () => {
    assert.deepEqual(columnMisses(text(20, 380), "text-column"), []);
    assert.deepEqual(columnMisses(text(60, 300), "text-column"), []);

    assert.deepEqual(columnMisses(text(0, 380), "text-column"), [
      '"Learn Spanish for travel" starts 20 past it and ends 20 inside it',
    ]);

    assert.deepEqual(columnMisses(text(30, 380), "text-column"), [
      '"Learn Spanish for travel" starts 10 inside it and ends 10 past it',
    ]);
  });

  it("names a text whose words the platform didn't hand over by its role and where it is", () => {
    const [block] = text(0, 380).elements;
    assert.ok(block);
    const readout = { ...block, text: undefined, textRole: "facts" as const };

    assert.deepEqual(columnMisses(fixtureCapture([readout]), "text-column"), [
      "the readout at (0, 120) starts 20 past it and ends 20 inside it",
    ]);
  });

  it("judges a text by its letters where the capture read them, not by a box that bleeds with its row", () => {
    assert.deepEqual(columnMisses(text(10, 400, [20, 120, 200, 68]), "text-column"), []);
    assert.equal(columnMisses(text(20, 380, [12, 120, 200, 68]), "text-column").length, 1);
  });
});
