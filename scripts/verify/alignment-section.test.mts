import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type Bounds } from "./alignment-capture.mts";
import { element, fixtureCapture, labelledRows } from "./alignment-fixtures.mts";
import { evaluateCapture } from "./alignment.mts";

describe("Apple list sections", () => {
  it("names the section text whose start misses the list column", () => {
    const section = element({
      bounds: [0, 44, 358, 22],
      column: [16, 342],
      group: null,
      id: "s0",
      ink: [24, 46, 55, 12],
      part: "section-text",
      text: "Sources",
    });

    const capture = { ...fixtureCapture([section]), platform: "apple" as const };
    const findings = evaluateCapture(capture);

    assert.ok(
      findings.some(
        (item) =>
          item.level === "fail" &&
          item.rule === "label-start" &&
          item.measured === 8 &&
          item.detail.includes('"Sources"'),
      ),
    );

    section.ink = [16.67, 46, 55, 12];
    assert.equal(evaluateCapture(capture).length, 0);
  });

  it("locates a section text whose drawing could not be measured", () => {
    const capture = fixtureCapture([
      element({
        bounds: [0, 44, 358, 22],
        group: null,
        id: "s0",
        ink: "not measured",
        part: "section-text",
      }),
    ]);

    const finding = evaluateCapture(capture).find((item) => item.rule === "ink");

    assert.equal(finding?.level, "not-measured");
    assert.match(finding.detail, /section text at y 44/u);
  });

  it("counts section text between Apple list cells as space without looking for a row label", () => {
    const [first, firstLabel, next, nextLabel] = labelledRows(2);
    assert.ok(first && firstLabel && next && nextLabel);

    const section = element({
      bounds: [0, 44, 358, 22],
      flow: "section",
      gapBefore: 0,
      id: "s0",
      part: "section-text",
    });

    const capture = {
      ...fixtureCapture([
        element({ gap: 0, group: null, id: "g", part: "group" }),
        { ...first, flow: "section" },
        firstLabel,
        section,
        { ...next, bounds: [0, 66, 358, 44] as Bounds, flow: "section" },
        nextLabel,
      ]),
      platform: "apple" as const,
    };

    assert.deepEqual(
      evaluateCapture(capture).filter((item) => item.rule === "label" || item.rule === "gap"),
      [],
    );

    capture.elements = capture.elements.map((part) =>
      part.id === section.id ? { ...part, part: "row" } : part,
    );

    assert.ok(evaluateCapture(capture).some((item) => item.rule === "label"));
  });
});
