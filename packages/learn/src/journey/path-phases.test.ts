import { describe, expect, it } from "vitest";
import { findOpenPhase, findOwnChapter } from "./path-phases";

function chapter(
  title: string,
  overrides: Partial<{
    chapterId: string | null;
    far: boolean;
    state: "current" | "done" | "upcoming";
    writing: boolean;
  }> = {},
) {
  return {
    chapterId: `id-${title}`,
    far: false,
    state: "upcoming" as const,
    title,
    writing: false,
    ...overrides,
  };
}

describe(findOwnChapter, () => {
  it("opens a phase that is one chapter named like it straight to that chapter", () => {
    const unit = chapter("Renting an apartment", { state: "current" });

    expect(
      findOwnChapter({ name: "Renting an apartment", phase: { chapters: [unit] } }),
    ).toStrictEqual(unit);
  });

  it("matches the chapter's title without case, accents or extra spaces", () => {
    const unit = chapter("Alugando um apartamento");

    expect(
      findOwnChapter({ name: "alugando um  Apartamento", phase: { chapters: [unit] } }),
    ).toStrictEqual(unit);
  });

  it("keeps a phase of several chapters as a phase", () => {
    const chapters = [chapter("Inside the atom"), chapter("Ions")];

    expect(findOwnChapter({ name: "Inside the atom", phase: { chapters } })).toBeNull();
  });
});

describe(findOpenPhase, () => {
  it("opens the phase holding the plan's next chapter", () => {
    const phases = [
      { chapters: [chapter("A", { state: "done" })], index: 0, state: "done" as const },
      { chapters: [chapter("B", { state: "current" })], index: 1, state: "current" as const },
      { chapters: [chapter("C")], index: 2, state: "upcoming" as const },
    ];

    expect(findOpenPhase(phases)).toBe(1);
  });

  it("opens the later phase with the next chapter while the current one waits for its challenge", () => {
    const phases = [
      { chapters: [chapter("A", { state: "done" })], index: 0, state: "current" as const },
      { chapters: [chapter("B", { state: "current" })], index: 1, state: "upcoming" as const },
    ];

    expect(findOpenPhase(phases)).toBe(1);
  });
});
