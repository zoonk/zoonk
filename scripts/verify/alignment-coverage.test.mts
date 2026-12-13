import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type Capture } from "./alignment-capture.mts";
import { element, fixtureCapture } from "./alignment-fixtures.mts";
import { readCaptures } from "./alignment-validate.mts";
import { evaluateFile } from "./alignment.mts";

function appleCapture(elements: Capture["elements"]): Capture {
  return {
    ...fixtureCapture(elements),
    measuredRules: ["one-height"],
    notMeasurable: {
      "centered-lines": "SwiftUI doesn't expose the lines",
      cut: "SwiftUI masks aren't visible",
      "line-end": "SwiftUI doesn't expose the words",
      "lone-word": "SwiftUI doesn't expose the words",
    },
    platform: "apple",
    unit: "pt",
  };
}

describe("native capture coverage", () => {
  it("fails and locates unreported rows and parts even when no group was found", () => {
    const capture = appleCapture([
      element({
        bounds: [0, 120, 1032, 44],
        group: null,
        id: "u0",
        ink: "not measured",
        name: "a list row no shared piece reports",
        part: "row",
        piece: "unreported",
      }),
      element({
        group: null,
        id: "p0",
        ink: [24, 210, 60, 16],
        part: "label",
        piece: "unreported",
        text: "Orphan label",
      }),
    ]);

    const result = evaluateFile({ captures: [capture] });

    assert.equal(result.summary.failed, true);
    const finding = result.findings.find((item) => item.level === "not-measured");
    assert.match(finding?.detail ?? "", /a list row no shared piece reports.*120/u);
    assert.match(finding?.detail ?? "", /Orphan label/u);
  });

  it("fails a validated capture whose summary reports unmeasured parts", () => {
    const capture = { ...appleCapture([]), measured: { notMeasured: 2, parts: 4 } };
    const parsed = readCaptures({ captures: [capture] });
    assert.ok(parsed.kind === "captures");

    const result = evaluateFile(parsed.file);

    assert.equal(result.summary.failed, true);

    assert.match(
      result.findings.find((item) => item.level === "not-measured")?.detail ?? "",
      /2 unmeasured/u,
    );
  });

  it("passes an Apple screen with a complete capture and no groups", () => {
    const capture = { ...appleCapture([]), measured: { notMeasured: 0, parts: 0 } };

    assert.equal(evaluateFile({ captures: [capture] }).summary.failed, false);
  });
});
