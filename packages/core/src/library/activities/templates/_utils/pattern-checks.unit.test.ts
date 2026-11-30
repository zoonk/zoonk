import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  formulaPassesExamples,
  isSpreadsheetFormula,
  readFormula,
  regexPassesExamples,
  testFormulaExamples,
} from "./pattern-checks";

describe(regexPassesExamples, () => {
  it("interrupts catastrophic backtracking while grading an answer", () => {
    const moduleUrl = new URL("../../activity-answers.ts", import.meta.url).href;
    const validationUrl = new URL("../../validate-activity.ts", import.meta.url).href;

    const source = `
      import { checkActivityAnswer } from ${JSON.stringify(moduleUrl)};
      import { validateActivity } from ${JSON.stringify(validationUrl)};
      const content = {
        check: { kind: "interaction", explanation: "" },
        fields: {
          hints: [], mode: "regex", shouldMatch: ["a".repeat(40)],
          shouldNotMatch: ["b"], solution: "^a+$", task: "Match the examples."
        },
        prompt: "Match the examples.", template: "patternTester"
      };
      const started = performance.now();
      const passed = checkActivityAnswer(content, {
        kind: "pattern", pattern: "a*".repeat(12) + "b"
      });
      const passedNegative = checkActivityAnswer({
        ...content,
        fields: { ...content.fields, shouldMatch: ["b"], shouldNotMatch: ["a".repeat(40)] }
      }, { kind: "pattern", pattern: "a*".repeat(12) + "b" });
      const recovered = checkActivityAnswer(content, { kind: "pattern", pattern: "^a+$" });
      const published = validateActivity({
        ...content, fields: { ...content.fields, solution: "a*".repeat(12) + "b" }
      }).ok;
      console.log(JSON.stringify({ elapsedMs: performance.now() - started, passed, passedNegative, published, recovered }));
    `;

    const result = spawnSync(
      process.execPath,
      ["--import", import.meta.resolve("tsx"), "--input-type=module", "--eval", source],
      { encoding: "utf8", timeout: 10_000 },
    );

    expect(result.error).toBeUndefined();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    expect(JSON.parse(result.stdout)).toStrictEqual({
      elapsedMs: expect.any(Number),
      passed: false,
      passedNegative: false,
      published: false,
      recovered: true,
    });

    expect(JSON.parse(result.stdout).elapsedMs).toBeLessThan(1000);
  });

  it.each([
    { passes: true, pattern: String.raw`(?<=ID:)\d+(?!\d)`, sample: "ID:42" },
    { passes: true, pattern: String.raw`^\p{L}+$`, sample: "ação" },
    { passes: true, pattern: "^.$", sample: "🦉" },
    { passes: false, pattern: "^a$", sample: "A" },
    { passes: false, pattern: "/a/i", sample: "A" },
    { passes: false, pattern: String.raw`^(a)\1$`, sample: "aa" },
    { passes: false, pattern: "(", sample: "a" },
  ])("preserves the browser's pattern rules for $pattern", ({ pattern, sample, passes }) => {
    expect(regexPassesExamples(pattern, { shouldMatch: [sample], shouldNotMatch: [""] })).toBe(
      passes,
    );
  });
});

describe(testFormulaExamples, () => {
  const examples = [
    { inputs: { A1: 100, B1: 0.2 }, output: 120 },
    { inputs: { A1: 50, B1: 0.5 }, output: 75 },
  ];

  const tolerance = { kind: "absolute", value: 0.01 } as const;

  it("gives each example's value and whether it's within tolerance", () => {
    expect(testFormulaExamples("=A1*(1+B1)", { examples, tolerance })).toStrictEqual([
      { expected: 120, passes: true, value: 120 },
      { expected: 75, passes: true, value: 75 },
    ]);

    expect(testFormulaExamples("A1+B1", { examples, tolerance })).toStrictEqual([
      { expected: 120, passes: false, value: 100.2 },
      { expected: 75, passes: false, value: 50.5 },
    ]);
  });

  it("has no value while the formula is empty or unfinished", () => {
    expect(testFormulaExamples("", { examples, tolerance })[0]).toStrictEqual({
      expected: 120,
      passes: false,
      value: null,
    });

    expect(testFormulaExamples("A1*(", { examples, tolerance })[0]?.value).toBeNull();
  });
});

describe(formulaPassesExamples, () => {
  const fiveKits = {
    examples: [
      { inputs: Object.fromEntries([["p", 3]]), output: 25 },
      { inputs: Object.fromEntries([["p", 8]]), output: 50 },
    ],
    tolerance: { kind: "absolute", value: 0 },
  } as const;

  it.each(["5*(p+2)", "=5*(p+2)", "5*p+10", "5(p+2)", "5 (p + 2)", "5p+10", "5×(p+2)"])(
    "passes %s, written the way the lesson writes it or with *",
    (formula) => {
      expect(formulaPassesExamples(formula, fiveKits)).toBe(true);
    },
  );

  it.each(["5(x+2)", "5(p+3)", "5(p+2"])("fails %s", (formula) => {
    expect(formulaPassesExamples(formula, fiveKits)).toBe(false);
  });
});

describe(readFormula, () => {
  it.each([
    ["5(p + 2)", ["p"], { kind: "readable" }],
    ["=A1*(1+B1)", ["A1", "B1"], { kind: "readable" }],
    ["5(x + 2)", ["p"], { kind: "unknownName", name: "x" }],
    ["5*(p + 2", ["p"], { kind: "openBracket" }],
    ["5(p + 2))", ["p"], { kind: "unreadable", readUpTo: "5(p + 2)" }],
    ["5 3", ["p"], { kind: "unreadable", readUpTo: "5" }],
    ["5 + $", ["p"], { kind: "unreadable", readUpTo: "5 +" }],
    ["5 +", ["p"], { kind: "unfinished" }],
    ["=A1(1+B1)", ["A1", "B1"], { kind: "unreadable", readUpTo: "=A1" }],
    ["=A1*(1+B1))", ["A1", "B1"], { kind: "unreadable", readUpTo: "=A1*(1+B1)" }],
    ["=", ["p"], { kind: "unfinished" }],
  ] as const)("reads %s", (formula, names, reading) => {
    expect(readFormula(formula, names)).toStrictEqual(reading);
  });
});

describe(isSpreadsheetFormula, () => {
  it.each([
    [["A1", "B1"], true],
    [["aa12"], true],
    [["p"], false],
    [["A1", "rate"], false],
    [[], false],
  ])("reads %j", (names, expected) => {
    expect(isSpreadsheetFormula(names)).toBe(expected);
  });
});
