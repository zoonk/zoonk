import { type Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { findMathOutsideCode } from "./math-spans";

function codeRanges(node: Nodes): { end: number; start: number }[] {
  if (node.type === "code" || node.type === "inlineCode") {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    return start === undefined || end === undefined ? [] : [{ end, start }];
  }

  return "children" in node ? node.children.flatMap((child) => codeRanges(child)) : [];
}

function normalizeMathInProse(prose: string, from = 0): string {
  const span = findMathOutsideCode(prose.slice(from), false);

  if (!span) {
    return prose.slice(from);
  }

  const start = from + span.start;
  const end = from + span.end;
  const before = prose.slice(from, start);
  const source = prose.slice(start, end);
  const content = span.content.trim();
  const linePrefix = prose.slice(prose.lastIndexOf("\n", start - 1) + 1, start);
  const lineSuffix = prose.slice(end).split("\n", 1)[0];
  const block = span.display && !linePrefix.trim() && !lineSuffix?.trim();
  const remaining = normalizeMathInProse(prose, end);

  if (
    source.startsWith("$$") ||
    prose[start - 1] === "\\" ||
    !content ||
    /\n[ \t]*\n/u.test(content)
  ) {
    return before + source + remaining;
  }

  const formula = block ? `\n\n$$\n${content}\n$$\n\n` : `$$${content}$$`;
  return before + formula + remaining;
}

export function normalizeTutorMath(markdown: string): string {
  if (!markdown.includes(String.raw`\(`) && !markdown.includes(String.raw`\[`)) {
    return markdown;
  }

  const code = codeRanges(fromMarkdown(markdown));
  let cursor = 0;
  let normalized = "";

  for (const { end, start } of code) {
    normalized += normalizeMathInProse(markdown.slice(cursor, start)) + markdown.slice(start, end);
    cursor = end;
  }

  return normalized + normalizeMathInProse(markdown.slice(cursor));
}

function readText(node: Nodes): string {
  if (node.type === "definition" || node.type === "html") {
    return "";
  }

  if ("value" in node) {
    return node.value;
  }

  if (node.type === "image" || node.type === "imageReference") {
    return node.alt ?? "";
  }

  if ("children" in node) {
    const separator = ["root", "blockquote", "list", "listItem", "table", "tableRow"].includes(
      node.type,
    )
      ? " "
      : "";

    return node.children.map(readText).join(separator);
  }

  return node.type === "break" ? " " : "";
}

export function markdownToPlainText(markdown: string): string {
  return readText(
    fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] }),
  )
    .replaceAll(/\s+/gu, " ")
    .trim();
}
