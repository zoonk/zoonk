/* oxlint-disable no-magic-numbers -- The fixtures are measurements in pixels. */
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type AlignmentFinding } from "./alignment-capture.mts";
import { failures, real } from "./alignment-fixtures.mts";
import { summarize } from "./alignment-summary.mts";
import { applyExceptions } from "./alignment.mts";

function undeclaredLoneWord(screen: string): AlignmentFinding {
  return {
    configuration: "phone touch en-US text ×2",
    detail: 'Greetings and introductions: "introductions" alone on its last line',
    level: "fail",
    message: "a wrapped button leaves one word alone",
    piece: "page",
    rule: "lone-word",
    scenario: "not declared",
    screen,
  };
}

describe("alignment exceptions", () => {
  it("keeps an excepted fault listed but resolved", () => {
    const findings = applyExceptions(failures(real("plan roadmap before 5ae2e06daa, phone")), [
      {
        configuration: "phone touch",
        grantedBy: "user",
        maxMeasured: 28,
        piece: "plan-roadmap",
        reason: "granted",
        relation: "end-edge",
        scenario: "/plan",
      },
    ]);

    assert.equal(findings[0]?.exception, "granted");
    assert.equal(summarize(findings).unresolved, 0);
  });

  it("resolves a fault the base has too, tracked in an issue, as it does a granted one", () => {
    const findings = applyExceptions(failures(real("plan roadmap before 5ae2e06daa, phone")), [
      {
        configuration: "phone touch",
        issue: 2790,
        maxMeasured: 28,
        piece: "plan-roadmap",
        reason: "on main too, fixed by #2790",
        relation: "end-edge",
        scenario: "/plan",
      },
    ]);

    assert.equal(findings[0]?.exception, "on main too, fixed by #2790");
    assert.equal(summarize(findings).unresolved, 0);
  });

  it("knows a capture with no declared scenario by its screen, so an exception covers that screen alone", () => {
    const findings = applyExceptions(
      [
        undeclaredLoneWord("PlanFinishScreenshots.phoneAtTwiceTheFontSize"),
        undeclaredLoneWord("TodayScreenshots.phoneAtTwiceTheFontSize"),
      ],
      [
        {
          configuration: "phone touch en-US text ×2",
          issue: 3133,
          maxMeasured: null,
          piece: "page",
          reason: "on main too",
          relation: "lone-word",
          scenario: "PlanFinishScreenshots.phoneAtTwiceTheFontSize",
        },
        {
          configuration: "phone touch en-US text ×2",
          issue: 3133,
          maxMeasured: null,
          piece: "page",
          reason: "every undeclared screen",
          relation: "lone-word",
          scenario: "not declared",
        },
      ],
    );

    assert.deepEqual(
      findings.map((item) => item.exception),
      ["on main too", undefined],
    );
  });

  it("covers only the words it names when one screen has two failures of one kind", () => {
    const loneWord = undeclaredLoneWord("PlanFinishScreenshots.phoneAtTwiceTheFontSize");

    const findings = applyExceptions(
      [
        loneWord,
        {
          ...loneWord,
          detail: '"The atom and the Schrödinger equ": "equation" alone on its last line',
        },
      ],
      [
        {
          configuration: "phone touch en-US text ×2",
          issue: 3133,
          maxMeasured: null,
          piece: "page",
          reason: "on main too",
          relation: "lone-word",
          scenario: "PlanFinishScreenshots.phoneAtTwiceTheFontSize",
          words: "Greetings and introductions",
        },
      ],
    );

    assert.deepEqual(
      findings.map((item) => item.exception),
      ["on main too", undefined],
    );
  });

  it("fails a known relationship that got worse in either direction", () => {
    const [original] = failures(real("plan roadmap before 5ae2e06daa, phone"));
    assert.ok(original);

    const findings = applyExceptions(
      [original, { ...original, measured: 108 }, { ...original, measured: -108 }],
      [
        {
          configuration: "phone touch",
          issue: 2790,
          maxMeasured: 28,
          piece: "plan-roadmap",
          reason: "on main too",
          relation: "end-edge",
          scenario: "/plan",
        },
      ],
    );

    assert.deepEqual(
      findings.map((item) => item.exception),
      ["on main too", undefined, undefined],
    );

    assert.equal(summarize(findings).unresolved, 1);
  });
});
