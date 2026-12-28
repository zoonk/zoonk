import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeOnly } from "./request-owners.mts";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");
const PIECE = "DesignSystem/Presenting.swift";
const PRESENTED = /\b(?<name>sheet|fullScreenCover|popover)\s*\(\s*(?:isPresented|item)\s*:/gu;

const REPLACEMENTS: Record<string, string> = {
  fullScreenCover: "presentsCover",
  popover: "presentsPopover",
  sheet: "presentsSheet",
};

describe("what opens over a page", () => {
  it("waits for the environment, which SwiftUI gives it late on a Mac", () => {
    const bare = globSync("**/*.swift", { cwd: SOURCES })
      .filter((file) => file !== PIECE)
      .flatMap((file) => {
        const source = codeOnly(readFileSync(path.join(SOURCES, file), "utf8"));

        return [...source.matchAll(PRESENTED)].map((match) => {
          const line = source.slice(0, match.index).split("\n").length;
          return `${file}:${line}: use ${REPLACEMENTS[match.groups?.name ?? ""]}`;
        });
      })
      .toSorted();

    expect(
      bare,
      "On a Mac, SwiftUI's own sheet, cover and popover draw their content before it can read a store, which closes the app",
    ).toStrictEqual([]);
  });
});
