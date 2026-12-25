import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { bracesAt } from "./request-owners.mts";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");
const TOP_BAR = /\.safeAreaBar\(edge:\s*\.top\b[^{]*\{/gu;
const LINE = /\b(?:Row)?Divider\(\)/u;
/** The hard edge draws its line at rest, before anything scrolls under the bar. */
const HARD_TOP_EDGE = /\.scrollEdgeEffectStyle\([^)]*\.hard[^)]*for:\s*\.top/gu;

export function barLines(source: string, file: string) {
  return [...source.matchAll(TOP_BAR)].flatMap((match) => {
    const body = bracesAt(source, match.index + match[0].length - 1);

    return LINE.test(body) ? [`${file}:${source.slice(0, match.index).split("\n").length}`] : [];
  });
}

describe("what sits under a page's or a task's top bar", () => {
  it("draws no line of its own", () => {
    const found = globSync("**/*.swift", { cwd: SOURCES }).flatMap((file) => {
      const source = readFileSync(path.join(SOURCES, file), "utf8");

      return [
        ...barLines(source, file),
        ...[...source.matchAll(HARD_TOP_EDGE)].map(
          (match) => `${file}:${source.slice(0, match.index).split("\n").length}`,
        ),
      ];
    });

    expect(
      found,
      "At rest a page's or a task's top bar and the page are one surface, as main's header is: drop the Divider or the hard top edge (a band in the page's own color covers what scrolls under)",
    ).toStrictEqual([]);
  });

  it("finds a Divider inside the bar's closure, not after it", () => {
    expect(
      barLines(
        ".safeAreaBar(edge: .top) {\n  segments\n    .overlay { Divider() }\n}\nDivider()",
        "Bar.swift",
      ),
    ).toStrictEqual(["Bar.swift:1"]);

    expect(
      barLines(".safeAreaBar(edge: .top) {\n  segments\n}\nDivider()", "Bar.swift"),
    ).toStrictEqual([]);
  });
});
