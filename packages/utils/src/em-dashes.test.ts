import { assert, constantFrom, nat, property, string } from "fast-check";
import { describe, expect, it } from "vitest";
import { createEmDashReplacer, replaceEmDashes } from "./em-dashes";

describe(replaceEmDashes, () => {
  it.each([
    [
      "Na contestação — a defesa escrita de quem responde — o advogado assina.",
      "Na contestação, a defesa escrita de quem responde, o advogado assina.",
    ],
    [
      "Cabem perdas e danos — reparação do prejuízo —, não anulação.",
      "Cabem perdas e danos, reparação do prejuízo, não anulação.",
    ],
    ["Clarify—don't guess.", "Clarify, don't guess."],
    ["— Could you repeat that?\n— Sure.", "Could you repeat that?\nSure."],
  ])("turns %j into %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });

  it.each([
    ["| Delivery | — | $14 |", "| Delivery | – | $14 |"],
    ["| Item | Cost |\n|---|---|\n| Tax | — |", "| Item | Cost |\n|---|---|\n| Tax | – |"],
  ])(
    "keeps a table cell that holds only a dash as a mark for none, as an en dash: %j",
    (text, expected) => {
      expect(replaceEmDashes(text)).toBe(expected);
    },
  );

  it.each([
    ["| Fee | 12 — 14 |", "| Fee | 12, 14 |"],
    ["— |x| is the distance from zero.", "|x| is the distance from zero."],
  ])("reads any other dash beside a pipe as prose: %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });

  it("keeps en dashes, which join ranges", () => {
    expect(replaceEmDashes("Nível B1–B2, artigos 1º–5º")).toBe("Nível B1–B2, artigos 1º–5º");
  });

  it.each([
    [
      "Rode `print('a — b')` — e veja:\n```python\nprint('a — b')\n```\nPronto — fim.",
      "Rode `print('a — b')`, e veja:\n```python\nprint('a — b')\n```\nPronto, fim.",
    ],
    ["Rode —\n```\n— x\n```\n— Sim.", "Rode\n```\n— x\n```\nSim."],
  ])("keeps code as written in %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });
});

function stream(pieces: string[]): string {
  const replacer = createEmDashReplacer();
  return pieces.map((piece) => replacer.push(piece)).join("") + replacer.end();
}

describe(createEmDashReplacer, () => {
  const TEXTS = [
    "Na contestação — a defesa escrita de quem responde — o advogado assina.",
    "— Could you repeat that?\n— Sure.",
    "Rode `a — b` — e veja:\n```js\nf('a — b');\n```\n— Sim — `x`.",
    "| A | B |\n|---|---|\n| x | — |\n—| — y | z — |\nTax \\| — fim",
  ];

  it.each(TEXTS)("reads %j as the whole text would, wherever the stream cuts it", (text) => {
    const expected = replaceEmDashes(text);
    const characters = text.split("");

    expect(stream(characters)).toBe(expected);

    characters.forEach((_, index) => {
      expect(stream([text.slice(0, index), text.slice(index)])).toBe(expected);
    });
  });

  it("sends a piece's words right away, holding back only what a dash could still change", () => {
    const replacer = createEmDashReplacer();

    expect(replacer.push("Sim, dá ")).toBe("Sim, dá");
    expect(replacer.push("— e")).toBe(", e");
    expect(replacer.end()).toBe("");
  });

  it("reads any text as the whole text would, wherever the stream cuts it", async () => {
    const pieces = constantFrom(
      "a",
      " ",
      "—",
      "`",
      "```",
      "~",
      "~~~",
      "\n",
      ".",
      "x — y",
      "|",
      "\\",
    );

    await assert(
      property(
        string({ maxLength: 16, unit: pieces }),
        nat({ max: 64 }),
        nat({ max: 64 }),
        (text, first, second) => {
          const [from, to] = [first, second].toSorted((left, right) => left - right);
          const cuts = [text.slice(0, from), text.slice(from, to), text.slice(to)];

          expect(stream(cuts)).toBe(replaceEmDashes(text));
        },
      ),
    );
  });
});
