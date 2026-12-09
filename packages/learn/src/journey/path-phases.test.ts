import { describe, expect, it } from "vitest";
import { findOwnChapter } from "./path-phases";

function chapter(title: string) {
  return { chapterId: `id-${title}`, title };
}

describe(findOwnChapter, () => {
  it("opens a phase that is one chapter named like it straight to that chapter", () => {
    const unit = chapter("Renting an apartment");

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
