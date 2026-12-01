import { type Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { findMathOutsideCode } from "./math-spans";

const QUOTE_PREFIX = /^(?: {0,3}> ?)*/u;

function protectedRanges(node: Nodes, markdown: string): { end: number; start: number }[] {
  const children =
    "children" in node ? node.children.flatMap((child) => protectedRanges(child, markdown)) : [];

  const end = node.position?.end.offset;
  const start = node.position?.start.offset;

  if (node.type === "link" || "url" in node || node.type === "code" || node.type === "inlineCode") {
    const from =
      node.type === "link" && markdown[start ?? -1] === "["
        ? (node.children.at(-1)?.position?.end.offset ?? start)
        : start;

    return from === undefined || end === undefined ? children : [...children, { end, start: from }];
  }

  return children;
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
  const linePrefix = markdown.slice(markdown.lastIndexOf("\n", start - 1) + 1, start);
  const lineSuffix = markdown.slice(end).split("\n", 1)[0];
  const quote = QUOTE_PREFIX.exec(linePrefix)?.[0] ?? "";
  const indent = linePrefix.slice(quote.length);
  const block = !indent.trim() && !lineSuffix?.trim();
  const remaining = normalizeMathInProse({ from: end, markdown, to });

  const lines = span.content
    .split("\n")
    .map((line, index) => (index > 0 && quote ? line.replace(QUOTE_PREFIX, "") : line));

  const content = lines.join("\n").trim();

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
    const latex = quote ? content.replaceAll("\n", " ") : content;
    return `${before}$$${latex}$$${remaining}`;
  }

  const latex = lines
    .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n")
    .trim();

  const formula = ["$$", ...latex.split("\n"), "$$"]
    .map((line) => `${linePrefix}${line}`)
    .join("\n");

  return quote
    ? `${before}\n${quote.trimEnd()}\n${formula}\n${quote.trimEnd()}${remaining}`
    : `${before}\n\n${formula}\n\n${remaining}`;
}

export function normalizeTutorMath(markdown: string): string {
  if (!markdown.includes(String.raw`\(`) && !markdown.includes(String.raw`\[`)) {
    return markdown;
  }

  const protectedSpans = protectedRanges(fromMarkdown(markdown), markdown);
  let cursor = 0;
  let normalized = "";

  for (const { end, start } of protectedSpans) {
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
