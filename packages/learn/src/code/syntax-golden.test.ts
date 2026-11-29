import { describe, expect, it } from "vitest";
import corpus from "./fixtures/syntax-golden.json";
import { codeLineText, highlightCode } from "./highlight-code";

describe("syntax highlighting corpus", () => {
  it.each(corpus)("$id", ({ code, language, lines, suffix }) => {
    const source = code + (suffix?.text.repeat(suffix.count) ?? "");
    const highlighted = highlightCode(source, language);

    expect(highlighted.map((line) => codeLineText(line))).toStrictEqual(source.split("\n"));

    expect(
      highlighted.map((line) =>
        line.map((token, index) => ({
          end: codeLineText(line.slice(0, index + 1)).length,
          kind: token.kind,
        })),
      ),
    ).toStrictEqual(lines);
  });
});
