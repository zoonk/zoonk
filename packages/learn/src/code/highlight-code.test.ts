import * as registry from "@zoonk/core/library/activities/programs/program-languages";
import { assert, property, string } from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { codeLineText, highlightCode } from "./highlight-code";

describe(highlightCode, () => {
  it("keeps every source character through incomplete edits", async () => {
    await assert(
      property(string(), (code) => {
        const lines = highlightCode(code, "js");

        expect(lines.map((line) => codeLineText(line))).toStrictEqual(code.split("\n"));
      }),
    );
  });

  it("renders an unsupported scanner requirement as plain text", () => {
    const language = registry.findLanguage("js");

    if (!language) {
      throw new Error("Missing JavaScript profile");
    }

    const lookup = vi.spyOn(registry, "findLanguage");

    try {
      lookup.mockReturnValueOnce({
        ...language,
        syntax: { ...language.syntax, requires: ["futureBoundary"] },
      });

      expect(highlightCode("const n = 42", "js")).toStrictEqual([
        [{ kind: "plain", text: "const n = 42" }],
      ]);
    } finally {
      lookup.mockRestore();
    }
  });
});
