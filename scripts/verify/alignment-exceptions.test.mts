import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type AlignmentFinding } from "./alignment-capture.mts";
import { element, failures, real } from "./alignment-fixtures.mts";
import { webCapture } from "./alignment-probe.mts";
import { alignmentLines, summarize } from "./alignment-summary.mts";
import { applyExceptions, evaluateCapture } from "./alignment.mts";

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

/** A public page's filled actions as a load reads them, one per label. */
function filledOn(path: string, labels: string[], surface = "page"): AlignmentFinding[] {
  const capture = webCapture({
    app: "main",
    page: {
      activeSurface: surface,
      elements: labels.map((text, index) =>
        element({
          group: null,
          id: `action.${index}`,
          part: "action",
          piece: "action",
          surface,
          text,
          variant: "filled",
        }),
      ),
    },
    path,
    scheme: "light",
    viewport: "phone",
  });

  return applyExceptions(evaluateCapture(capture).filter((item) => item.rule === "one-filled"));
}

describe("a tool page's two filled actions", () => {
  it("are granted in every language, however the page's address names it", () => {
    const granted = [
      filledOn("/features/mind-maps", ["Make my map", "Build my plan"]),
      filledOn("/en/features/mind-maps", ["Make my map", "Build my plan"]),
      filledOn("/pt/features/mind-maps", ["Criar meu mapa", "Montar meu plano"]),
      filledOn("/ja/features/short-lessons", ["解説する", "プランを作る"]),
      filledOn("/pt/features/mind-maps?utm_source=x", ["Criar meu mapa", "Montar meu plano"]),
      filledOn("/en/features/short-lessons/", ["Explain it", "Build my plan"]),
    ];

    for (const findings of granted) {
      assert.equal(findings.length, 1);
      assert.equal(summarize(findings).unresolved, 0);
    }
  });

  it("stay a failure with a third one, in a dialog over the page, and on a page that isn't a tool's", () => {
    const third = filledOn("/pt/features/mind-maps", ["Criar meu mapa", "Montar meu plano", "Ver"]);
    const dialog = filledOn("/features/mind-maps", ["Log in", "Build my plan"], "dialog");
    const other = filledOn("/pt/features/study-plan", ["Criar meu mapa", "Montar meu plano"]);

    assert.equal(summarize(third).unresolved, 1);
    assert.equal(summarize(dialog).unresolved, 1);
    assert.equal(summarize(other).unresolved, 1);
  });

  it("lists what the grant covers apart from the same failure elsewhere", () => {
    const lines = alignmentLines([
      ...filledOn("/features/mind-maps", ["Make my map", "Build my plan"]),
      ...filledOn("/features/study-plan", ["Make my map", "Build my plan"]),
    ]).filter((line) => line.startsWith("- "));

    assert.equal(lines.length, 2);

    assert.deepEqual(
      lines.map((line) => line.includes("(excepted:")),
      [true, false],
    );
  });
});

describe("alignment exceptions", () => {
  it("keeps an excepted fault listed but resolved", () => {
    const findings = applyExceptions(failures(real("plan roadmap before 5ae2e06daa, phone")), [
      {
        configuration: "phone touch",
        grantedBy: "user",
        maxMeasured: 28,
        piece: "list-group",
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
        piece: "list-group",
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
          piece: "list-group",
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
