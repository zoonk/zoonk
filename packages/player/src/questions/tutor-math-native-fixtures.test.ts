import { math } from "@streamdown/math";
import { normalizeTutorMath } from "@zoonk/utils/markdown-text";
import remarkParse from "remark-parse";
import { defaultRemarkPlugins } from "streamdown";
import { unified } from "unified";
import { describe, expect, it } from "vitest";

const QUOTED_SUM = "> The sum is \\(x\n> + y\\).";
const SEPARATE_QUOTE_PARAGRAPHS = "> Before \\(x\n>\n> + y\\).";

const CASES = [
  String.raw`$$\frac{1}{2} x^2$$`,
  "$$x^2 + 1$$",
  String.raw`$$\{a, b\} \cup \{c\}$$`,
  "$$2*3*4 = 24$$",
  "$$\nv = \\sqrt{2gh}\n$$",
  "The speed is:\n\n$$\nv = \\sqrt{2gh}\n$$\n\nso it grows with height.",
  String.raw`The area is $$\frac{1}{2} x^2$$ here.`,
  "It costs $5, or $10 with tax.",
  "Let $x$ be even.",
  "Write `$$x^2$$` to typeset it.",
  "```\n$$x^2$$\n```",
  "The sum $$x + 1 never closes.",
  "Compare $$a^2$$ with $$b^2$$.",
  "- First, $$x^2$$\n- Then the rest",
  "**Bold** words, a [link](https://example.com) and $$E = mc^2$$ in one answer.",
  "Some code:\n\n    $$x^2$$",
  "1. Use\n   $$\n   x^2\n   $$",
  "> $$\n> x^2\n> $$",
  "> The area is $$x^2$$ here.",
  "> It is $$x\n> y$$ in a quote.",
  "> It is $$x\n> + y$$ in a quote.",
  "Before $$x\n## Heading\ny$$ end",
  "Before $$x\n\nAfter y$$ end",
  String.raw`The value \(S_0\) starts at $5 and \(t\) counts hours.`,
  String.raw`The value \\(t\\) counts hours.`,
  "The speed is:\n\n\\[\nv = \\sqrt{2gh}\n\\]\n\nIt grows with height.",
  "Use `\\(x\\)` as code.\n\n```text\n\\[x\\]\n```\n\nThen use \\(t\\) as math.",
  String.raw`An incomplete formula \(x + 1`,
  String.raw`Replace \[Your Name\] with your name. Read arr\[0\].`,
  String.raw`- \[x\] Done`,
  "Read `arr` \\[0\\]",
  "1. Compute:\n   \\[\n   v = \\sqrt{2gh}\n   \\]\n2. Next",
  "> Speed:\n> \\[\n> v = \\sqrt{2gh}\n> \\]\n> The result grows with height.",
  QUOTED_SUM,
  SEPARATE_QUOTE_PARAGRAPHS,
  String.raw`Read [the example](https://example.test/value\(x\)), then use \(x^2\).`,
] as const;

type MarkdownNode = { children?: MarkdownNode[]; type: string; value?: string };

function collectFormulas(node: MarkdownNode): { display: boolean; latex: string }[] {
  if (node.type === "math" || node.type === "inlineMath") {
    return [{ display: node.type === "math", latex: node.value ?? "" }];
  }

  return (node.children ?? []).flatMap((child) => collectFormulas(child));
}

/** The remark plugins `TutorMarkdown`'s Streamdown runs, in its order. */
const parser = unified()
  .use(remarkParse)
  .use(Object.values(defaultRemarkPlugins))
  .use([math.remarkPlugin]);

describe("buddy math as native apps must find it", () => {
  it("keeps a multiline inline sum together inside a blockquote", () => {
    const tree: MarkdownNode = parser.runSync(parser.parse(normalizeTutorMath(QUOTED_SUM)));

    expect(tree.children?.map(({ type }) => type)).toStrictEqual(["blockquote"]);
    expect(collectFormulas(tree)).toStrictEqual([{ display: false, latex: "x + y" }]);
  });

  it("does not join an inline formula across separate paragraphs of a blockquote", () => {
    expect(normalizeTutorMath(SEPARATE_QUOTE_PARAGRAPHS)).toBe(SEPARATE_QUOTE_PARAGRAPHS);
  });

  it("keeps display math inside its blockquote", () => {
    const markdown = normalizeTutorMath("> Compute:\n> \\[\n> x^2\n> \\]\n> Continue.");
    const tree: MarkdownNode = parser.runSync(parser.parse(markdown));

    expect(tree.children?.map(({ type }) => type)).toStrictEqual(["blockquote"]);
    expect(collectFormulas(tree)).toStrictEqual([{ display: true, latex: "x^2" }]);
  });

  it("preserves a link's escaped parentheses while typesetting its label and the surrounding prose", () => {
    const original = String.raw`[\(x\)](https://example.test/value\(x\)), then \(y\).`;

    expect(normalizeTutorMath(original)).toBe(
      String.raw`[$$x$$](https://example.test/value\(x\)), then $$y$$.`,
    );
  });

  it("keeps a bracketed display formula under its list item", () => {
    const markdown = normalizeTutorMath("1. Compute:\n   \\[\n   x^2\n   \\]\n2. Next");
    const tree: MarkdownNode = parser.runSync(parser.parse(markdown));
    const [list] = tree.children ?? [];

    expect(list?.type).toBe("list");

    expect(list?.children?.map(collectFormulas)).toStrictEqual([
      [{ display: true, latex: "x^2" }],
      [],
    ]);
  });

  it("lists the formulas the web typesets in each answer", async () => {
    const cases = CASES.map((text) => ({
      formulas: collectFormulas(parser.runSync(parser.parse(normalizeTutorMath(text)))),
      text,
    }));

    await expect(`${JSON.stringify({ cases }, null, 2)}\n`).toMatchFileSnapshot(
      "tutor-math-native-fixtures.json",
    );
  });
});
