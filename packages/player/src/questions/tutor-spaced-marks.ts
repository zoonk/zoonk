import { isBoxedInlineCode } from "@zoonk/learn/code/inline-code";
import { LINE_BOX, isolateRightToLeftPieces } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks, splitMarkAtStart } from "@zoonk/utils/spaced-marks";

type HastNode = {
  children?: HastNode[];
  properties?: { className?: string[] };
  tagName?: string;
  type: string;
  value?: string;
};

/** A formula is still `<code class="language-math">` here, since this runs before it's drawn. */
function isBox({ children, properties, tagName }: HastNode): boolean {
  return (
    tagName === "code" &&
    (properties?.className?.includes("language-math") === true ||
      isBoxedInlineCode(children?.[0]?.value ?? ""))
  );
}

function keepMarks(node: HastNode): void {
  if (node.tagName === "code") {
    return;
  }

  if (node.type === "text" && node.value) {
    node.value = keepSpacedMarks(node.value);
  }

  node.children?.forEach(keepMarks);

  node.children = node.children?.map((child, index, siblings) => {
    const next = siblings[index + 1];

    if (!isBox(child) || next?.type !== "text") {
      return child;
    }

    const { mark, rest } = splitMarkAtStart(next.value ?? "");

    if (!mark) {
      return child;
    }

    next.value = rest;

    return {
      children: [child, { type: "text", value: mark }],
      properties: { className: ["inline-flex", "max-w-full", "items-baseline"] },
      tagName: "span",
      type: "element",
    };
  });
}

const INLINE_TAGS = new Set(["a", "code", "del", "em", "strong"]);

type TextPiece = { apart: boolean; node: HastNode | null; text: string };

function getPieces({ apart, node }: { apart: boolean; node: HastNode }): TextPiece[] {
  if (node.type === "text") {
    return [{ apart, node, text: node.value ?? "" }];
  }

  const isMath = node.properties?.className?.includes("language-math");

  if (!isMath && INLINE_TAGS.has(node.tagName ?? "")) {
    return node.children?.flatMap((child) => getPieces({ apart: true, node: child })) ?? [];
  }

  if (!isMath && node.tagName !== "pre") {
    isolateLines(node);
  }

  return [{ apart: false, node: null, text: LINE_BOX }];
}

function isolateLines({ children = [] }: HastNode): void {
  const pieces = children.flatMap((node) => getPieces({ apart: false, node }));

  for (const [index, value] of isolateRightToLeftPieces(pieces).entries()) {
    const node = pieces[index]?.node;

    if (node) {
      node.value = value;
    }
  }
}

export function rehypeKeepSpacedMarks() {
  return (root: HastNode) => {
    isolateLines(root);
    keepMarks(root);
  };
}
