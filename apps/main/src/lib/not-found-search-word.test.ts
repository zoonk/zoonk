import { describe, expect, it } from "vitest";
import { getNotFoundSearchWord } from "./not-found-search-word";

describe(getNotFoundSearchWord, () => {
  it("decodes accents and survives a broken escape", () => {
    expect(getNotFoundSearchWord("/cursos/f%C3%ADsica")).toBe("física");
    expect(getNotFoundSearchWord("/plan/%E0%A4%A")).toBe("plan");
  });
});
