import { type Definition, type Nodes, type Paragraph, type Text } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";

/** GFM autolinks these in plain text, and no escape stops it, so such words become inline code. */
const AUTOLINK_TEXT = /:\/\/|www|@/iu;

/** Without any of these, nothing in a text can become a link. */
const LINK_SIGN = /[[<@&]|www|http/iu;

/** The parser's time grows with the square of how deep quotes and lists nest on one line… */
const DEEP_NESTING = /^(?:[ \t]*(?:>|(?:[-+*]|\d{1,9}[.)])[ \t])){21}/mu;

/** …and of how many emphasis marks one paragraph has. */
const MAX_EMPHASIS_MARKS = 1000;

/**
 * GFM finds some addresses in plain text only after parsing, and what it makes of them has no place
 * in the source. That step runs here on one text at a time (`readAddresses`), so every node of the
 * tree says where it's written.
 */
const GFM_NODES = gfmFromMarkdown().map(({ transforms: _transforms, ...nodes }) => nodes);
const FIND_ADDRESSES = gfmFromMarkdown().flatMap(({ transforms }) => transforms ?? []);

type Rewrite = {
  definitions: ReadonlyMap<string, Definition>;
  isAllowed: (href: string) => boolean;
  /** Nothing inside a link's label is a link of its own. */
  isInLink: boolean;
  kept: string[];
  removed: string[];
  source: string;
};

function getChildren(node: Nodes): readonly Nodes[] {
  return "children" in node ? node.children : [];
}

function getSpan(node: Nodes): { end: number; start: number } {
  return { end: node.position?.end.offset ?? 0, start: node.position?.start.offset ?? 0 };
}

const MARKDOWN_PUNCTUATION = /[!-/:-@[-`{-~]/gu;

/** Past this many rewrites the whole text becomes a code block rather than risk a link. */
const MAX_REWRITES = 16;

function readWords(node: Nodes): string {
  if (node.type === "text" || node.type === "inlineCode") {
    return node.value;
  }

  if (node.type === "image" || node.type === "imageReference") {
    return node.alt ?? "";
  }

  return getChildren(node)
    .map((child) => readWords(child))
    .join("");
}

function toCodeSpan(words: string): string {
  const longestTicks = Math.max(0, ...(words.match(/`+/gu) ?? []).map((ticks) => ticks.length));
  const fence = "`".repeat(longestTicks + 1);

  return `${fence} ${words} ${fence}`;
}

function spliceChildren({
  end,
  node,
  rewrite,
  start,
}: {
  end: number;
  node: Nodes;
  rewrite: Rewrite;
  start: number;
}): string {
  let text = "";
  let cursor = start;

  for (const child of getChildren(node)) {
    const span = getSpan(child);
    text += rewrite.source.slice(cursor, span.start) + rewriteNode(child, rewrite);
    cursor = span.end;
  }

  return text + rewrite.source.slice(cursor, end);
}

function rewriteLabel(node: Nodes, rewrite: Rewrite): string {
  const children = getChildren(node);
  const [first] = children;
  const last = children.at(-1);

  if (!first || !last) {
    return "";
  }

  return spliceChildren({
    end: getSpan(last).end,
    node,
    rewrite: { ...rewrite, isInLink: true },
    start: getSpan(first).start,
  });
}

function rewriteLink({
  href,
  node,
  rewrite,
}: {
  href: string | null;
  node: Nodes;
  rewrite: Rewrite;
}): string {
  const label = rewriteLabel(node, rewrite);

  if (href !== null && rewrite.isAllowed(href)) {
    rewrite.kept.push(href);
    return `[${label}](${href})`;
  }

  rewrite.removed.push(href ?? "");

  return AUTOLINK_TEXT.test(readWords(node)) ? toCodeSpan(readWords(node)) : label;
}

function escapeMarkdown(words: string): string {
  return words.replaceAll(MARKDOWN_PUNCTUATION, String.raw`\$&`);
}

function rewriteImage(alt: string, rewrite: Rewrite): string {
  rewrite.removed.push("image");
  return AUTOLINK_TEXT.test(alt) ? toCodeSpan(alt) : escapeMarkdown(alt);
}

function readAddresses(node: Text): Paragraph["children"] {
  const paragraph: Paragraph = { children: [{ ...node }], type: "paragraph" };

  for (const find of FIND_ADDRESSES) {
    find({ children: [paragraph], type: "root" });
  }

  return paragraph.children;
}

function rewriteText(node: Text, rewrite: Rewrite): string {
  const { end, start } = getSpan(node);
  const written = rewrite.source.slice(start, end);
  const pieces = rewrite.isInLink ? [] : readAddresses(node);
  const hrefs = pieces.flatMap((piece) => (piece.type === "link" ? [piece.url] : []));
  const refused = new Set(hrefs.filter((href) => !rewrite.isAllowed(href)));

  if (refused.size === 0) {
    rewrite.kept.push(...hrefs);
    return written;
  }

  return pieces
    .map((piece) => {
      const words = readWords(piece);

      if (piece.type !== "link") {
        return written === node.value ? words : escapeMarkdown(words);
      }

      if (refused.has(piece.url)) {
        rewrite.removed.push(piece.url);
        return toCodeSpan(words);
      }

      rewrite.kept.push(piece.url);
      return `[${escapeMarkdown(words)}](${piece.url})`;
    })
    .join("");
}

function rewriteNode(node: Nodes, rewrite: Rewrite): string {
  if (node.type === "text") {
    return rewriteText(node, rewrite);
  }

  if (node.type === "link") {
    return rewriteLink({ href: node.url, node, rewrite });
  }

  if (node.type === "linkReference") {
    const href = rewrite.definitions.get(node.identifier)?.url ?? null;
    return rewriteLink({ href, node, rewrite });
  }

  if (node.type === "image" || node.type === "imageReference") {
    return rewriteImage(node.alt ?? "", rewrite);
  }

  if (node.type === "definition" || node.type === "html") {
    rewrite.removed.push(node.type);
    return "";
  }

  return spliceChildren({ ...getSpan(node), node, rewrite });
}

function collectDefinitions(node: Nodes, found: Map<string, Definition>): Map<string, Definition> {
  if (node.type === "definition" && !found.has(node.identifier)) {
    found.set(node.identifier, node);
  }

  for (const child of getChildren(node)) {
    collectDefinitions(child, found);
  }

  return found;
}

function rewriteOnce({
  isAllowed,
  markdown,
}: {
  isAllowed: (href: string) => boolean;
  markdown: string;
}): Rewrite & { markdown: string } {
  const tree = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: GFM_NODES });

  const rewrite: Rewrite = {
    definitions: collectDefinitions(tree, new Map()),
    isAllowed,
    isInLink: false,
    kept: [],
    removed: [],
    source: markdown,
  };

  const text = spliceChildren({ end: markdown.length, node: tree, rewrite, start: 0 });

  return { ...rewrite, markdown: text };
}

function toCodeBlock(markdown: string): string {
  const longestFence = Math.max(2, ...(markdown.match(/`+/gu) ?? []).map((ticks) => ticks.length));
  const fence = "`".repeat(longestFence + 1);

  return `${fence}text\n${markdown}\n${fence}`;
}

function isTangled(markdown: string): boolean {
  return (
    DEEP_NESTING.test(markdown) ||
    markdown
      .split(/\n[ \t]*\n/u)
      .some((paragraph) => (paragraph.match(/\*+|_+|~+/gu)?.length ?? 0) > MAX_EMPHASIS_MARKS)
  );
}

/**
 * Every link `isAllowed` rejects becomes its label, images their escaped alt text, and raw HTML and
 * link definitions go; everything else stays as written. Removing a link can make a new one, so it
 * rereads until nothing changes and the result's only links are approved ones.
 */
export function keepAllowedMarkdownLinks({
  isAllowed,
  markdown,
}: {
  isAllowed: (href: string) => boolean;
  markdown: string;
}): { kept: string[]; markdown: string; removed: string[] } {
  if (!LINK_SIGN.test(markdown)) {
    return { kept: [], markdown, removed: [] };
  }

  if (isTangled(markdown)) {
    return { kept: [], markdown: toCodeBlock(markdown), removed: ["tangled"] };
  }

  const removed: string[] = [];
  let text = markdown;

  for (let rewrites = 0; rewrites < MAX_REWRITES; rewrites += 1) {
    const reading = rewriteOnce({ isAllowed, markdown: text });
    removed.push(...reading.removed);

    if (reading.markdown === text) {
      return { kept: reading.kept, markdown: text, removed };
    }

    text = reading.markdown;
  }

  return { kept: [], markdown: toCodeBlock(markdown), removed: [...removed, "unsettled"] };
}
