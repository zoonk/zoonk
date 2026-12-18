import { type DefaultTreeAdapterMap, parseFragment } from "parse5";
import { isCodeTooLong } from "./program-languages";
import { MAX_PROGRAM_OUTPUT_LENGTH, capProgramText } from "./program-limits";

type Node = DefaultTreeAdapterMap["childNode"];

function lineFor(node: Node) {
  if ("tagName" in node) {
    const attributes = node.attrs
      .map(({ name, value }) => ` ${name}=${JSON.stringify(value)}`)
      .join("");

    return `<${node.tagName}${attributes}>`;
  }

  if ("value" in node && node.value.trim()) {
    return JSON.stringify(node.value.trim());
  }

  return null;
}

export function htmlTree(code: string) {
  const limit = { output: "", status: "tooMuchOutput" as const };

  if (isCodeTooLong(code)) {
    return limit;
  }

  const lines: string[] = [];

  const pending = parseFragment(code)
    .childNodes.toReversed()
    .map((node) => ({ depth: 0, node }));

  let length = 0;

  while (pending.length > 0) {
    const current = pending.pop();

    if (!current) {
      break;
    }

    const { node, depth } = current;
    const line = lineFor(node);

    if (line !== null) {
      const text = "  ".repeat(depth) + line;
      length += text.length + Number(lines.length > 0);
      lines.push(text);

      if (length > MAX_PROGRAM_OUTPUT_LENGTH) {
        return { ...limit, output: capProgramText(lines.join("\n")) };
      }
    }

    if ("childNodes" in node) {
      const children = "content" in node ? node.content.childNodes : node.childNodes;

      for (const child of children.toReversed()) {
        pending.push({ depth: depth + 1, node: child });
      }
    }
  }

  return { output: lines.join("\n"), status: "done" as const };
}
