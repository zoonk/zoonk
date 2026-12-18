import { describe, expect, it } from "vitest";
import { mistakeFor, outputRows, programWithEdits, sameOutput } from "./code-runner-program";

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

describe(mistakeFor, () => {
  it("finds the feedback for the output a likely mistake prints", () => {
    const mistakes = [{ feedback: "range stops before its end.", output: "4950" }];

    expect(mistakeFor("4950\n", mistakes)).toStrictEqual(mistakes[0]);
    expect(mistakeFor("5050\n", mistakes)).toBeNull();
  });
});

describe(outputRows, () => {
  it("aligns normalized rows, including a blank line, and marks each differing span in UTF-16", () => {
    const rows = outputRows({ expected: " 3  \n\n🍎5x\n8\n9", output: "3\n\n🍎12x\n18\n" });

    expect(rows.map((row) => row.matches)).toStrictEqual([true, true, false, false, false]);

    expect(rows[2]?.difference).toStrictEqual({
      expected: { from: 2, to: 3 },
      output: { from: 2, to: 4 },
    });

    expect(rows[3]?.difference).toStrictEqual({ expected: null, output: { from: 0, to: 1 } });
    expect(rows[4]).toMatchObject({ expected: "9", output: undefined });
  });

  it("distinguishes no run from nothing printed and keeps extra output", () => {
    expect(outputRows({ expected: "a", output: null })[0]?.difference).toBeNull();

    expect(outputRows({ expected: "a", output: "" })[0]?.difference?.expected).toStrictEqual({
      from: 0,
      to: 1,
    });

    expect(outputRows({ expected: "a", output: "a\nb" })[1]).toMatchObject({
      expected: undefined,
      matches: false,
      output: "b",
    });
  });
});
