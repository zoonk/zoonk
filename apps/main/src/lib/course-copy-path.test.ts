import { describe, expect, it } from "vitest";
import { getCourseCopyPathname } from "./course-copy-path";

describe(getCourseCopyPathname, () => {
  it.each([
    ["/en/b/ai/c/japanese", null],
    ["/en/b/ai/c/japanese/ch/kana/l/hiragana", null],
    ["/pt/b/ai/c/biologia-pt/ch/celulas", null],
    ["/es/b/ai/c/ingles-es-2", null],
    ["/pt/b/ai/c/japanese/share-card", null],
    ["/pt/courses", null],
    ["/pt/b/ai/c/japanese", "/pt/copy/b/ai/c/japanese"],
    ["/en/b/ai/c/biologia-pt/ch/celulas/", "/en/copy/b/ai/c/biologia-pt/ch/celulas"],
    ["/de/b/ai/c/ingles-es-2/ch/verbos/l/ser", "/de/copy/b/ai/c/ingles-es-2/ch/verbos/l/ser"],
    ["/ja/b/ai/c/learn-gpt", "/ja/copy/b/ai/c/learn-gpt"],
  ])("routes %s to %s", (resolved, expected) => {
    expect(getCourseCopyPathname(resolved)).toBe(expected);
  });
});
