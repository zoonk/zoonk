import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type Content, type LinePage, type OutlinedBox, type Rule } from "./lines-probe.mts";
import { lineFindings } from "./lines.mts";

const COLUMN = { left: 35, right: 643 };

function rule(label: string, top: number): Rule {
  return { label, top, ...COLUMN };
}

function text(top: number, bottom = top + 16): Content {
  return { bottom, top, ...COLUMN };
}

function box(label: string, top: number, bottom: number, overrides: Partial<OutlinedBox> = {}) {
  return { bottom, control: false, label, top, ...COLUMN, ...overrides };
}

/** The writing tool the owner reported: a rule over the field's label, the field, a rule under it. */
const writing: LinePage = {
  boxes: [box('"Sua resposta para Cauê"', 253, 300, { control: true })],
  content: [text(130, 195), text(228, 242), text(253, 300), text(335, 355)],
  rules: [rule('"Sua resposta para Cauê"', 212), rule('"Sua resposta para Cauê"', 313)],
};

describe("lines that separate nothing (D2)", () => {
  it("names the rules around the owner's writing field with the fix", () => {
    const findings = lineFindings(writing);

    assert.equal(findings.length, 1);

    assert.match(
      findings[0]?.message ?? "",
      /a field with a rule above and below it.* Remove both rules/u,
    );
  });

  it("names a rule under a field when nothing is above it to pair with", () => {
    const findings = lineFindings({ ...writing, rules: [rule("div", 313)] });

    assert.match(findings[0]?.message ?? "", /a rule 13 px from the edge of .* remove the rule/u);
  });

  it("names two rules drawn on one place", () => {
    const findings = lineFindings({
      boxes: [],
      content: [text(0), text(40)],
      rules: [rule("row", 20), rule("section", 24)],
    });

    assert.match(findings[0]?.message ?? "", /two rules 4 px apart, nothing between. Keep one/u);
  });

  it("leaves a list's rows, a field in a card and a chip in a card alone", () => {
    const list: LinePage = {
      boxes: [
        box("card", 400, 560),
        box("field", 480, 524, { control: true }),
        box("Eyebrow", 416, 438),
      ],
      content: [text(16), text(60), text(104), text(448), text(480, 524)],
      rules: [rule("Reminders", 44), rule("Sounds", 88)],
    };

    assert.deepEqual(lineFindings(list), []);
  });
});
