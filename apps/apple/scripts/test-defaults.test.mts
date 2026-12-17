import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const TESTS = path.join(import.meta.dirname, "../ZoonkTests");
const HELPER = "TestDefaults.swift";

describe("a unit test's settings", () => {
  it("come from ownDefaults()", () => {
    const shared = globSync("**/*.swift", { cwd: TESTS })
      .filter((file) => file !== HELPER)
      .flatMap((file) => {
        const source = readFileSync(path.join(TESTS, file), "utf8");

        return [
          ...source.matchAll(
            /UserDefaults\(suiteName:|(?:defaults:|UserDefaults =)\s*\.standard\b/gu,
          ),
        ].map((match) => `${file}:${source.slice(0, match.index).split("\n").length}: ${match[0]}`);
      });

    expect(
      shared,
      "On the Mac a named store, .standard included, is a file in the user's Preferences that every checkout's test run shares; use ownDefaults()",
    ).toStrictEqual([]);
  });
});
