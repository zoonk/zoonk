import { describe, expect, it } from "vitest";
import { fromBoldParts, toBoldParts, toggleBold, withoutBold } from "./bold-parts";

const LESSON_TEXTS = [
  "The Sun is **150,000,000,000** meters away.\n\nA hydrogen atom is **tiny**.",
  "- **Producers** make their own food: the grass\n- **Consumers** eat them",
  "In Python, `2 ** 3 ** 2` is 512, and **that** surprises people.",
  String.raw`Write $1.5 \times 10^{11}$ m, so **don't** count zeros. It costs R$ **80**.`,
  "Half **open, _leaning_ and 2 * 3 * 4",
  "```python\nx = a**b\n```\nThen **run** it.",
  "** not bold ** and **bold**",
  "",
];

describe(toBoldParts, () => {
  it("gives a lesson's text back exactly as it was when nobody changed it", () => {
    expect(LESSON_TEXTS.map((text) => fromBoldParts(toBoldParts(text)))).toStrictEqual(
      LESSON_TEXTS,
    );
  });

  it("finds the bold a learner sees, and leaves code alone", () => {
    expect(toBoldParts("Use `a ** b ** c` with **care**.")).toStrictEqual([
      { isBold: false, text: "Use `a ** b ** c` with " },
      { isBold: true, text: "care" },
      { isBold: false, text: "." },
    ]);

    expect(withoutBold("**16** seconds")).toBe("16 seconds");
  });
});

describe(fromBoldParts, () => {
  it("never writes marks the player would show, whatever the bold grew into", () => {
    expect(
      fromBoldParts([
        { isBold: true, text: "First " },
        { isBold: true, text: "line\nand the next\n" },
        { isBold: false, text: "plain" },
        { isBold: true, text: " " },
      ]),
    ).toBe("**First line**\n**and the next**\nplain ");
  });
});

function toggle(text: string, start: number, end = start) {
  return fromBoldParts(toggleBold(toBoldParts(text), { end, start }));
}

describe(toggleBold, () => {
  it("makes what's picked bold, and plain again", () => {
    expect(toggle("Pump it to 80 psi", 11, 17)).toBe("Pump it to **80 psi**");
    expect(toggle("Pump it to **80 psi**", 11, 17)).toBe("Pump it to 80 psi");
    expect(toggle("Pump **it to 80** psi", 0, 7)).toBe("**Pump it to 80** psi");
  });

  it("takes the word the caret is in, or all of its bold", () => {
    expect(toggle("Pump it to 80 psi", 2)).toBe("**Pump** it to 80 psi");
    expect(toggle("Pump it to **80 psi** now", 12)).toBe("Pump it to 80 psi now");
  });
});
