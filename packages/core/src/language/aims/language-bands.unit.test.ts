import { type CefrLevel } from "@zoonk/utils/cefr";
import { describe, expect, it } from "vitest";
import { countPassedChapters } from "./language-bands";

const TAGS: Record<string, readonly CefrLevel[]> = {
  "1": ["A1"],
  "2": ["A2"],
  "?": [],
  both: ["A1", "A2"],
};

/** The chapter a learner past A1 opens on, counting from 1. */
function opensOn(tags: string): number {
  return countPassedChapters(tags.split(" ").map((tag) => TAGS[tag] ?? [])) + 1;
}

describe(countPassedChapters, () => {
  it.each([
    { on: 15, tags: "both 1 1 1 1 1 1 1 1 2 both 1 1 1 2 2 2 2 both 2 2 2 1 2 both 2 both" },
    { on: 16, tags: "2 1 1 1 1 1 1 1 1 1 1 1 1 2 1 2 2 2 2 2 2 2 2 2" },
    { on: 17, tags: "2 1 both 1 1 1 2 both 1 1 both 1 1 1 1 1 2 both 2 2 2 2 2 2 2 2 2" },
  ])("opens a real course on its $on, whatever stray tags come before", ({ on, tags }) => {
    expect(opensOn(tags)).toBe(on);
  });

  it("opens on a chapter that teaches something, even when the last one is tagged low", () => {
    expect(opensOn("1 1 2 2 1")).toBe(3);
  });

  it("passes the first meeting alone while nobody has tagged the chapters, and every one when all are A1", () => {
    expect(opensOn("? ? ? ?")).toBe(2);
    expect(opensOn("1 1 ? ?")).toBe(3);
    expect(opensOn("1 1 1")).toBe(4);
  });
});
