import { describe, expect, it } from "vitest";
import { type RichInlineSegment } from "./rich-inline-segments";
import {
  markRichBlocks,
  parseRichBlocks,
  parseRichInline,
  parseRichLine,
  splitAtFigures,
} from "./rich-text-parser";

function words(value: string): RichInlineSegment[] {
  return [{ kind: "text", text: value }];
}

describe(parseRichBlocks, () => {
  it("keeps a fenced block's code exactly as written, with its language", () => {
    const code = "for i in range(3):\n    if i > 0:\n\n        print(i)  \nprint('fim')";

    expect(
      parseRichBlocks(`Veja este código:\n\n\`\`\`python\n${code}\n\`\`\`\n\nO que ele mostra?`),
    ).toStrictEqual([
      { kind: "paragraph", lines: [words("Veja este código:")] },
      { code, kind: "code", language: "python" },
      { kind: "paragraph", lines: [words("O que ele mostra?")] },
    ]);
  });

  it("starts a block right under a sentence and reads Markdown inside it as code", () => {
    expect(
      parseRichBlocks("Em\n```\n- **x** | $y$\n| a | b |\n|---|---|\n```\no valor muda."),
    ).toStrictEqual([
      { kind: "paragraph", lines: [words("Em")] },
      { code: "- **x** | $y$\n| a | b |\n|---|---|", kind: "code", language: null },
      { kind: "paragraph", lines: [words("o valor muda.")] },
    ]);
  });

  it("numbers a list's steps on across a code block between them", () => {
    expect(
      parseRichBlocks("1. Install it:\n   ```bash\n   npm i zod\n   ```\n2. Run it.\n3. Done."),
    ).toStrictEqual([
      { items: [words("Install it:")], kind: "list", start: 1 },
      { code: "npm i zod", kind: "code", language: "bash" },
      { items: [words("Run it."), words("Done.")], kind: "list", start: 2 },
    ]);

    expect(parseRichBlocks("- a\n- b")).toStrictEqual([
      { items: [words("a"), words("b")], kind: "list", start: null },
    ]);
  });
});

describe(markRichBlocks, () => {
  it("never marks inside code, and marks the sentence after it", () => {
    const blocks = parseRichBlocks("```python\nprint('hi')\n```\nThe program prints hi.");

    expect(markRichBlocks(blocks, "prints hi")).toStrictEqual([
      { code: "print('hi')", kind: "code", language: "python" },
      {
        kind: "paragraph",
        lines: [
          [
            { kind: "text", text: "The program " },
            { kind: "text", marked: true, text: "prints hi" },
            { kind: "text", text: "." },
          ],
        ],
      },
    ]);
  });
});

describe(parseRichLine, () => {
  it("reads a code block among words as one run of inline code", () => {
    expect(
      parseRichLine({
        parseProse: parseRichInline,
        text: "Use\n```python\nfor i in range(3):\n    print(i)\n```\nto count.",
      }),
    ).toStrictEqual([
      { kind: "text", text: "Use" },
      { kind: "text", text: " " },
      { kind: "code", text: "for i in range(3): print(i)" },
      { kind: "text", text: " " },
      { kind: "text", text: "to count." },
    ]);
  });
});

describe(splitAtFigures, () => {
  const code = '```ts title="a.ts"\nconst a = 1;\n\nsend(a);\n```';
  const table = "| It says | Do this |\n| - | - |\n| `401` | Log in |";

  it("sets the words before and after one run of code and tables apart from it", () => {
    expect(splitAtFigures(`Send it.\n\n${code}\n\n${table}\n\nOnce is enough.`)).toStrictEqual({
      after: "Once is enough.",
      figures: `${code}\n\n${table}`,
      isBrief: false,
      words: "Send it.",
    });

    expect(splitAtFigures(`Send it.\n\n${code}`)).toMatchObject({ after: "", figures: code });
  });

  it.each([
    [true, "a few lines", code],
    [true, "one prompt a phone wraps", `\`\`\`\n${"word ".repeat(40)}\n\`\`\``],
    [false, "a file", `\`\`\`ts\n${"send();\n".repeat(7)}\`\`\``],
    [false, "one prompt as long as a page", `\`\`\`\n${"word ".repeat(60)}\n\`\`\``],
  ])("says it's %s that %s are brief", (isBrief, _name, figures) => {
    expect(splitAtFigures(`Send it.\n\n${figures}`)).toMatchObject({ isBrief });
  });

  it.each([
    ["words alone", "Send it."],
    ["code alone", code],
    ["words and code in turn", `Send it.\n\n${code}\n\nThen run it.\n\n${code}`],
  ])("leaves %s whole", (_name, text) => {
    expect(splitAtFigures(text)).toBeNull();
  });
});
