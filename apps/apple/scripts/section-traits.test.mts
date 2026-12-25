import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");
const LIST = "DesignSystem/ZoonkList.swift";

const SECTION_MODIFIERS: Record<string, string> = {
  Margins: "sectionTrailingMargin",
  Separator: "sectionTopSeparator",
  Spacing: "sectionSpacing",
};

function systemModifiers(pattern: RegExp, replacement: (match: RegExpExecArray) => string) {
  return globSync("**/*.swift", { cwd: SOURCES })
    .filter((file) => file !== LIST)
    .flatMap((file) => {
      const source = readFileSync(path.join(SOURCES, file), "utf8");

      return [...source.matchAll(pattern)].map((match) => {
        const line = source.slice(0, match.index).split("\n").length;
        return `${file}:${line}: use ${replacement(match)} instead of ${match[0]}`;
      });
    })
    .toSorted();
}

describe("a section's own spacing, margins and separators", () => {
  it("reach the section ZoonkList builds again from its rows", () => {
    expect(
      systemModifiers(
        /\.listSection(?<name>Spacing|Margins|Separator)\s*\(/gu,
        (match) => `.${SECTION_MODIFIERS[match.groups?.name ?? ""]}(`,
      ),
      "ZoonkList rebuilds every section, which drops the system's listSection… modifiers set on it",
    ).toStrictEqual([]);
  });
});

describe("a row's own insets", () => {
  it("reach ZoonkList, which sets every edge of a row at once", () => {
    expect(
      systemModifiers(/\.listRowInsets\s*\(/gu, () => ".rowInsets(.top, .bottom or .all, length)"),
      "A row whose content is a button drops the edges another listRowInsets call set, so its words sit 8pt in from the column",
    ).toStrictEqual([]);
  });
});
