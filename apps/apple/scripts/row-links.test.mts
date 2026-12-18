import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");

/** `RowLink` itself, a link drawn as a button whose style shows no chevron, and debug galleries. */
const ALLOWED = new Set(["DesignSystem/RowLink.swift", "Features/Account/LoginView.swift"]);

describe("a row that pushes a page", () => {
  it("ends in the app's chevron, as a button row does", () => {
    const bare = globSync("**/*.swift", { cwd: SOURCES })
      .filter((file) => !ALLOWED.has(file) && !file.startsWith("Testing/"))
      .flatMap((file) => {
        const source = readFileSync(path.join(SOURCES, file), "utf8");

        return [...source.matchAll(/\bNavigationLink\s*[({]/gu)].map((match) => {
          const line = source.slice(0, match.index).split("\n").length;
          return `${file}:${line}: use RowLink, or PageLink for an AppRoute`;
        });
      })
      .toSorted();

    expect(
      bare,
      "A NavigationLink draws the system's chevron, which differs from DisclosureChevron in size, color and place",
    ).toStrictEqual([]);
  });
});
