import { describe, expect, it } from "vitest";
import { findOwnChapter, getPhaseMark } from "./path-phases";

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

describe(getPhaseMark, () => {
  it("marks a phase the learner left with lessons done as started, though the plan moved on", () => {
    expect(getPhaseMark({ lessonsDone: 3, state: "upcoming" })).toBe("started");
  });

  it("marks a phase with no lesson done as untouched", () => {
    expect(getPhaseMark({ lessonsDone: 0, state: "upcoming" })).toBe("untouched");
  });

  it("marks the learner's place as started before they do a lesson there", () => {
    expect(getPhaseMark({ lessonsDone: 0, state: "current" })).toBe("started");
  });

  it("marks a phase with every lesson done or known as finished", () => {
    expect(getPhaseMark({ lessonsDone: 5, state: "done" })).toBe("finished");
  });
});
