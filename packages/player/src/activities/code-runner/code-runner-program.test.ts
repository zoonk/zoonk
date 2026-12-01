import { describe, expect, it } from "vitest";
import {
  hasPythonSyntaxHint,
  mistakeFor,
  outputDifference,
  programWithEdits,
  sameOutput,
} from "./code-runner-program";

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

describe(outputDifference, () => {
  it("marks the changed character in the displayed text after ignored whitespace", () => {
    const output = "\n  First  \r\n👋 Hellp";
    const expected = "First\n👋 Hello";
    const difference = outputDifference({ expected, output });

    expect(output.slice(difference?.output?.from, difference?.output?.to)).toBe("p");
    expect(expected.slice(difference?.expected?.from, difference?.expected?.to)).toBe("o");
  });

  it("marks only the pane that contains the first missing or extra row", () => {
    expect(outputDifference({ expected: "A\nB", output: "A" })).toStrictEqual({
      expected: { from: 2, to: 3 },
      output: null,
    });

    expect(outputDifference({ expected: "A", output: "A\nB" })).toStrictEqual({
      expected: null,
      output: { from: 2, to: 3 },
    });

    expect(outputDifference({ expected: "A", output: "\n " })).toBeNull();
  });
});

describe(hasPythonSyntaxHint, () => {
  it.each([
    "SyntaxError: invalid syntax. Perhaps you forgot a comma?",
    "SyntaxError: unterminated string literal (detected at line 1)",
    "SyntaxError: '(' was never closed",
    "SyntaxError: expected ':'",
  ])("recognizes a punctuation error in %s", (error) => {
    expect(hasPythonSyntaxHint(error)).toBe(true);
  });

  it("keeps a general syntax error as a diagnostic without punctuation advice", () => {
    expect(hasPythonSyntaxHint("SyntaxError: invalid syntax")).toBe(false);
  });
});
