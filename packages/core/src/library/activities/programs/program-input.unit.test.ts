import { describe, expect, it } from "vitest";
import { inputReadByStep } from "./program-input";

describe(inputReadByStep, () => {
  it("counts each read call on a traced line, never one written in a string or a comment", () => {
    const python = [
      'name = input("Name: ")  # input() returns text',
      'print("Call input() to read")',
      "a, b = input(), input()",
    ].join("\n");

    const javascript = [
      'const name = prompt("prompt() asks");  // prompt() again',
      "const note = `prompt() inside a template`;",
    ].join("\n");

    const trace = [{ line: 1 }, { line: 2 }, { line: 3 }];

    expect(
      inputReadByStep({ code: python, input: ["a", "b", "c"], language: "python", trace }),
    ).toStrictEqual([1, 1, 3]);

    expect(
      inputReadByStep({
        code: javascript,
        input: ["a", "b"],
        language: "javascript",
        trace: trace.slice(0, 2),
      }),
    ).toStrictEqual([1, 1]);
  });

  it("counts no read past the last input line, as prompt() then returns null", () => {
    expect(
      inputReadByStep({
        code: "a = prompt()\nb = prompt()",
        input: ["Ana"],
        language: "javascript",
        trace: [{ line: 1 }, { line: 2 }],
      }),
    ).toStrictEqual([1, 1]);
  });
});
