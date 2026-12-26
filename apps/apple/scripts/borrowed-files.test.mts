import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const tests = path.resolve(import.meta.dirname, "../ZoonkTests");

describe("a file ZoonkTests reads from another app or package", () => {
  it("is where the test looks for it, since moving it there runs no Apple test", () => {
    const missing = globSync("**/*.swift", { cwd: tests }).flatMap((test) => {
      const source = readFileSync(path.join(tests, test), "utf8");

      return [...source.matchAll(/"(?<file>(?:\.\.\/){2,}[^"\\]+\.\w+)"/gu)]
        .map((match) => match.groups?.file ?? "")
        .filter((file) => !existsSync(path.join(tests, file)))
        .map((file) => `${test}: ${file}`);
    });

    expect(missing).toStrictEqual([]);
  });
});
