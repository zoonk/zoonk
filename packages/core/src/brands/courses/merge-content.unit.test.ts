import { describe, expect, it } from "vitest";
import { mergeContent } from "./merge-content";

function option(id: string, isCorrect: boolean, text = id) {
  return { id, isCorrect, reason: `Why ${id}`, text };
}

const was = {
  options: [option("a", true), option("b", false)],
  question: "Which one?",
  title: "Old",
};

describe(mergeContent, () => {
  it("joins two people's edits of different lines, one that took a line off included", () => {
    const { title: _title, ...untitled } = was;

    expect(
      mergeContent({
        mine: { ...untitled, question: "Mine?" },
        theirs: { ...was, options: [option("a", true, "Theirs"), option("b", false)] },
        was,
      }),
    ).toStrictEqual({
      conflicts: [],
      content: { options: [option("a", true, "Theirs"), option("b", false)], question: "Mine?" },
    });
  });

  it("keeps mine and names the line when both changed it", () => {
    expect(
      mergeContent({ mine: { ...was, title: "Mine" }, theirs: { ...was, title: "Theirs" }, was }),
    ).toStrictEqual({ conflicts: [["title"]], content: { ...was, title: "Mine" } });
  });

  // Joined option by option, two people picking another right answer would leave two right ones.
  it.each([
    { theirs: [option("a", false), option("b", false), option("c", true)], what: "right answer" },
    { theirs: [option("a", true)], what: "answers" },
  ])("never mixes two versions of a question's $what", ({ theirs }) => {
    const mine = { ...was, options: [option("a", false), option("b", true)] };

    expect(mergeContent({ mine, theirs: { ...was, options: theirs }, was })).toStrictEqual({
      conflicts: [["options"]],
      content: mine,
    });
  });
});
