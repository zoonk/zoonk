import { describe, expect, it } from "vitest";
import { getNotFoundSearchWord } from "./not-found-search-word";

describe(getNotFoundSearchWord, () => {
  it("reads the last segment as words", () => {
    expect(getNotFoundSearchWord("/plan/exam")).toBe("exam");
    expect(getNotFoundSearchWord("/courses/light-waves")).toBe("light waves");
  });

  it("skips ids and codes for the words before them", () => {
    expect(getNotFoundSearchWord("/courses/light-waves/42")).toBe("light waves");
    expect(getNotFoundSearchWord("/lessons/8846d3b2-defe-82f5-8c02-dc5c0c319b37")).toBe("lessons");
    expect(getNotFoundSearchWord("/c/a1b2c3")).toBe("");
  });

  it("keeps a word with a year in it", () => {
    expect(getNotFoundSearchWord("/goals/enem-2027")).toBe("enem 2027");
  });

  it("decodes accents and survives a broken escape", () => {
    expect(getNotFoundSearchWord("/cursos/f%C3%ADsica")).toBe("física");
    expect(getNotFoundSearchWord("/plan/%E0%A4%A")).toBe("plan");
  });

  it("finds nothing on a path without words", () => {
    expect(getNotFoundSearchWord("/")).toBe("");
    expect(getNotFoundSearchWord("/123")).toBe("");
  });
});
