import { describe, expect, it } from "vitest";
import { getNotFoundSearchWord } from "./not-found-search-word";

describe(getNotFoundSearchWord, () => {
  it("decodes accents and survives a broken escape", () => {
    expect(getNotFoundSearchWord("/cursos/f%C3%ADsica")).toBe("física");
    expect(getNotFoundSearchWord("/plan/%E0%A4%A")).toBe("plan");
  });

  it("keeps a username whole", () => {
    expect(getNotFoundSearchWord("/@leo_marsh2/skills")).toBe("skills");
    expect(getNotFoundSearchWord("/@leo_marsh2")).toBe("@leo_marsh2");
  });
});
