import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");
const LIST = "DesignSystem/ZoonkList.swift";
const SYSTEM_MODIFIER = /\.listSection(?<name>Spacing|Margins|Separator)\s*\(/gu;

function systemSectionModifiers(): string[] {
  return globSync("**/*.swift", { cwd: SOURCES })
    .filter((file) => file !== LIST)
    .flatMap((file) => {
      const source = readFileSync(path.join(SOURCES, file), "utf8");

      return [...source.matchAll(SYSTEM_MODIFIER)].map((match) => {
        const line = source.slice(0, match.index).split("\n").length;
        return `${file}:${line}: use .section${match.groups?.name}( instead of ${match[0]}`;
      });
    })
    .toSorted();
}

describe("a section's own spacing, margins and separators", () => {
  it("reach the section ZoonkList builds again from its rows", () => {
    expect(
      systemSectionModifiers(),
      "ZoonkList rebuilds every section, which drops the system's listSection… modifiers set on it",
    ).toStrictEqual([]);
  });
});
