import { describe, expect, it } from "vitest";
import { programWithEdits, runHint, sameOutput } from "./code-runner-program";

describe(programWithEdits, () => {
  it("replaces only the edited lines", () => {
    const starter = "total = 0\nfor n in range(1, 100):\n    total += n\nprint(total)";

    expect(programWithEdits(starter, { 2: "for n in range(1, 101):" })).toBe(
      "total = 0\nfor n in range(1, 101):\n    total += n\nprint(total)",
    );
  });
});

describe(sameOutput, () => {
  it("ignores trailing spaces and blank lines, like grading", () => {
    expect(sameOutput("5050\n", "5050")).toBe(true);
    expect(sameOutput("a  \nb", "a\nb")).toBe(true);
    expect(sameOutput("5050", "4950")).toBe(false);
  });
});

function hintFor(
  expected: string,
  output: string,
  { input = [], readLines = null }: { input?: string[]; readLines?: number | null } = {},
) {
  return runHint({ expected, input, mistakes: [], output, readLines });
}

describe(runHint, () => {
  const order = "3\n5\n15\n8";

  it("says the Input was never read, or read only in part", () => {
    expect(
      hintFor("Producto: Botella\nBotella", "Botella", { input: ["Botella"], readLines: 0 }),
    ).toStrictEqual({ kind: "inputNotRead" });

    expect(hintFor("a\nb", "a", { input: ["x", "y"], readLines: 1 })).toStrictEqual({
      count: 2,
      kind: "inputPartlyRead",
      read: 1,
    });
  });

  it("names the first output line that differs and how", () => {
    expect(hintFor(order, "3\n5.0\n15\n8.0")).toStrictEqual({
      actual: "5.0",
      expected: "5",
      kind: "decimal",
      line: 2,
    });

    expect(hintFor(order, "3\n5\n4\n8")).toMatchObject({ kind: "differs", line: 3 });

    expect(
      hintFor("Producto: Botella\nBotella", "Producto:Botella\nBotella", {
        input: ["Botella"],
        readLines: 1,
      }),
    ).toMatchObject({ kind: "spacing", line: 1 });

    expect(hintFor("Hola", "hola")).toMatchObject({ kind: "letterCase", line: 1 });
    expect(hintFor("5", "5.00")).toMatchObject({ kind: "decimal", line: 1 });
    expect(hintFor("5.5", "5.50")).toMatchObject({ kind: "numberFormat", line: 1 });
    expect(hintFor("0", "-0.0")).toMatchObject({ kind: "decimal", line: 1 });

    expect(hintFor("9007199254740992", "9007199254740993")).toMatchObject({ kind: "differs" });
    expect(hintFor("5", "5.0000000000000001")).toMatchObject({ kind: "differs" });
    expect(hintFor("ος", "ΟΣ")).toMatchObject({ kind: "letterCase" });
  });

  it("tells a missing, extra or blank line apart", () => {
    expect(hintFor("a\nb", "a")).toStrictEqual({ expected: "b", kind: "missing", line: 2 });
    expect(hintFor("a", "a\nb")).toStrictEqual({ actual: "b", kind: "extra", line: 2 });
    expect(hintFor("a\nb\nc", "a\n\nc")).toMatchObject({ expected: "b", kind: "blank", line: 2 });
    expect(hintFor("a\n\nb", "a")).toStrictEqual({ kind: "missingBlank", line: 2 });
    expect(hintFor("a", "a\n\nb")).toStrictEqual({ kind: "extraBlank", line: 2 });

    expect(hintFor("a\n\nc", "a\nb\nc")).toMatchObject({
      actual: "b",
      kind: "shouldBeBlank",
      line: 2,
    });
  });

  it("gives nothing for a match and the exercise's own feedback for its mistake", () => {
    expect(hintFor("x", "x")).toBeNull();

    expect(
      runHint({
        expected: order,
        input: [],
        mistakes: [{ feedback: "Multiply the price.", output: "3\n5\n8\n8" }],
        output: "3\n5\n8\n8\n",
        readLines: null,
      }),
    ).toStrictEqual({ feedback: "Multiply the price.", kind: "authored" });
  });

  it("cuts a long value and keeps backticks from closing the code", () => {
    const hint = hintFor("a", `\`${"🍎".repeat(70)}`);

    expect(hint).toMatchObject({ actual: `'${"🍎".repeat(59)}…`, kind: "differs" });
  });
});
