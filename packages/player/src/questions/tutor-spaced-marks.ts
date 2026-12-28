import { isBoxedInlineCode } from "@zoonk/learn/code/code-listing";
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

export function rehypeKeepSpacedMarks() {
  return keepMarks;
}
