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

function normalizeMathInProse({
  from,
  markdown,
  to,
}: {
  from: number;
  markdown: string;
  to: number;
}): string {
  const span = findMathOutsideCode(markdown.slice(from, to), false);

  if (!span) {
    return markdown.slice(from, to);
  }

  const start = from + span.start;
  const end = from + span.end;
  const before = markdown.slice(from, start);
  const source = markdown.slice(start, end);
  const content = span.content.trim();
  const linePrefix = markdown.slice(markdown.lastIndexOf("\n", start - 1) + 1, start);
  const lineSuffix = markdown.slice(end).split("\n", 1)[0];
  const block = !linePrefix.trim() && !lineSuffix?.trim();
  const remaining = normalizeMathInProse({ from: end, markdown, to });

  if (
    source.startsWith("$$") ||
    markdown[start - 1] === "\\" ||
    !content ||
    /\n[ \t]*\n/u.test(content) ||
    (span.display && !block)
  ) {
    return before + source + remaining;
  }

  if (!span.display) {
    return `${before}$$${content}$$${remaining}`;
  }

  const latex = span.content
    .split("\n")
    .map((line) => (line.startsWith(linePrefix) ? line.slice(linePrefix.length) : line))
    .join("\n")
    .trim();

  const formula = ["$$", ...latex.split("\n"), "$$"]
    .map((line) => `${linePrefix}${line}`)
    .join("\n");

  return `${before}\n\n${formula}\n\n${remaining}`;
}

export function normalizeTutorMath(markdown: string): string {
  if (!markdown.includes(String.raw`\(`) && !markdown.includes(String.raw`\[`)) {
    return markdown;
  }

  const code = codeRanges(fromMarkdown(markdown));
  let cursor = 0;
  let normalized = "";

  for (const { end, start } of code) {
    normalized +=
      normalizeMathInProse({ from: cursor, markdown, to: start }) + markdown.slice(start, end);

    cursor = end;
  }

  return normalized + normalizeMathInProse({ from: cursor, markdown, to: markdown.length });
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
