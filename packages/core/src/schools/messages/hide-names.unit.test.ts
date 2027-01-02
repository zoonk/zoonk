import { describe, expect, it } from "vitest";
import { hideNames, listNamesIn, sayNames, showNames, toNameWords } from "./hide-names";

const SCHOOL = toNameWords([
  "Maria Eduarda",
  "dos Santos",
  "João",
  "Will",
  "O'Neill",
  "Omar",
  "عمر",
  "小明",
  "Li",
  "Bo",
  "Wu",
  "ana silva",
  "rosa",
  "Costa e Silva",
  "de Souza",
]);

describe(hideNames, () => {
  it.each([
    ["Ximena says Omar’s bus is late", ["Omar"]],
    ["a maria eduarda e o joao não vieram", ["maria", "eduarda", "joao"]],
    ["Will you tell Will?", ["Will"]],
    ["Call +1 (503) 555-0143 or ana@example.com", ["ana@example.com", "+1 (503) 555-0143"]],
    ["小明今天没有来", ["小明"]],
    ["لم يصل عمر اليوم", ["عمر"]],
    ["Li hit Bo again, and Wu saw it.", ["Li", "Bo", "Wu"]],
    ["ana silva and ROSA too", ["ana", "silva", "ROSA"]],
  ])("takes everyone's name out of %j and puts it back as written", (text, names) => {
    const hidden = hideNames(text, SCHOOL);

    expect(hidden.names).toStrictEqual(names);

    for (const name of names) {
      expect(hidden.text).not.toContain(name);
    }

    expect(showNames(hidden.text, hidden)).toBe(text);
  });

  it("leaves the small words between names, and words that only hold one", () => {
    const words = "O livro dos animais e de Omaro, li e gostei do bo";

    expect(hideNames(words, SCHOOL)).toStrictEqual({ names: [], text: words });
  });

  it.each([
    ["Ms Green and mr green, but a green leaf", ["Green", "green"]],
    ["Dr. Baker helped the baker", ["Baker"]],
    ["A professora costa e a costa do Brasil", ["costa"]],
    ["森先生は森にいる", ["森"]],
    ["A tia ana e miss Grace saw grace. Grace won.", ["ana", "Grace"]],
  ])("takes a teacher's name out of %j where it's a name, and leaves the word", (text, names) => {
    const hidden = hideNames(text, [], {
      afterTitles: ["Ana", "Grace"],
      alsoWords: ["Green", "Baker", "Costa", "森"],
      of: "text",
    });

    expect(hidden.names).toStrictEqual(names);
    expect(showNames(hidden.text, hidden)).toBe(text);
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
    expect(sayNames(hidden, () => "your child")).toBe("0 and your child");
  });

  it("says a whole name once, however many words it has", () => {
    const hidden = hideNames("Maria Eduarda dos Santos can talk with Omar", SCHOOL);

    expect(sayNames(hidden, (words) => `[${words.join(" ")}]`)).toBe(
      "[Maria Eduarda Santos] can talk with [Omar]",
    );
  });
});
