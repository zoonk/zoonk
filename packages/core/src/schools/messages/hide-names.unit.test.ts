import { describe, expect, it } from "vitest";
import { hideNames, listNamesIn, readNamesAs, showNames, toNameWords } from "./hide-names";

const SCHOOL = toNameWords([
  "Maria Eduarda",
  "dos Santos",
  "João",
  "Will",
  "O'Neill",
  "Omar",
  "عمر",
  "小明",
]);

describe(hideNames, () => {
  it.each([
    ["Ximena says Omar’s bus is late", ["Omar"]],
    ["a maria eduarda e o joao não vieram", ["maria", "eduarda", "joao"]],
    ["Will you tell Will?", ["Will"]],
    ["Call +1 (503) 555-0143 or ana@example.com", ["+1 (503) 555-0143", "ana@example.com"]],
    ["小明今天没有来", ["小明"]],
    ["لم يصل عمر اليوم", ["عمر"]],
  ])("takes everyone's name out of %j and puts it back as written", (text, names) => {
    const hidden = hideNames(text, SCHOOL);

    expect(hidden.names).toStrictEqual(names);

    for (const name of names) {
      expect(hidden.text).not.toContain(name);
    }

    expect(showNames(hidden.text, hidden)).toBe(text);
  });

  it("leaves the small words between names, and words that only hold one", () => {
    const { names, text } = hideNames("O livro dos animais, de Omaro", SCHOOL);

    expect({ names, text }).toStrictEqual({ names: [], text: "O livro dos animais, de Omaro" });
  });

  it("turns down a translation that lost a name or made one up", () => {
    const hidden = hideNames("Omar hit Will", SCHOOL);

    expect(showNames("⟦1⟧ was hit by ⟦0⟧", hidden)).toBe("Will was hit by Omar");
    expect(showNames("He hit ⟦1⟧", hidden)).toBeNull();
    expect(showNames("⟦0⟧ hit ⟦1⟧ and ⟦2⟧", hidden)).toBeNull();
  });

  it("finds a name a text uses only as a word of its own, however it's written", () => {
    expect(listNamesIn("O joao e os animais de Omaro", SCHOOL)).toStrictEqual(new Set(["João"]));
    expect(listNamesIn("Quantas ações há?".normalize("NFD"), SCHOOL)).toStrictEqual(new Set());
    expect(listNamesIn("What is 4 \u2126 plus 2 \u2126?", SCHOOL)).toStrictEqual(new Set());
  });

  it("can't be fooled by brackets somebody typed", () => {
    const hidden = hideNames("⟦0⟧ and Omar", SCHOOL);

    expect(showNames(hidden.text, hidden)).toBe("0 and Omar");
    expect(readNamesAs(hidden.text, "your child")).toBe("0 and your child");
  });
});
