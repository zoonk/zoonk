import { type Element, type ElementContent, type Nodes } from "hast";

/** Around a block of code, its file's name sits this near. */
const NEAR = 4;
/** The boxes right around it that can say its language. */
const NEXT_TO = 2;
const MOST_NAME = 120;
const NAME_ATTRIBUTES = ["dataTitle", "dataFilename", "dataFile", "filename", "title"] as const;
const LANGUAGE_CLASS = /(?:^|\s)(?:language|lang|highlight-source|brush:)-?\s*(?<name>[\w+#-]+)/u;
const NUMBERS = /(?:^|[\s_-])(?:line-?numbers?|linenos?|gutter|ln)(?:$|[\s_-])/iu;

const LIT =
  /(?:^|[\s_-])(?:highlighted|line--highlighted|theme-code-block-highlighted-line|hll|marked)(?:$|[\s_-])/iu;

const LINE = /(?:^|\s)(?:line|code-line|token-line|ec-line|view-line)(?:$|\s)/u;
const FILE = /^[^\s:]*(?:\/|\.)[^\s:]*$/u;
const NOT_CODE = new Set(["button", "svg", "style", "script", "input", "textarea"]);
const OWN_LINE = new Set(["div", "li", "p", "tr"]);

const isElement = (node: Nodes): node is Element => node.type === "element";

function getClasses({ properties }: Element): string {
  const { className } = properties;
  return Array.isArray(className) ? className.join(" ") : "";
}

function getText(node: Nodes, isSkipped: (node: Element) => boolean): string {
  if (node.type === "text") {
    return node.value;
  }

  return "children" in node && !(isElement(node) && isSkipped(node))
    ? node.children.map((child) => getText(child, isSkipped)).join("")
    : "";
}

const isNumbers = (node: Element) =>
  NUMBERS.test(getClasses(node)) || node.properties.dataLineNumber !== undefined;

type Written = {
  /** A line ended, and no break says so yet: some tools leave that to the page's styles. */
  isOver: boolean;
  /** The one being written, from 1. */
  line: number;
  lit: number[];
  pieces: string[];
};

function write(written: Written, text: string): void {
  if (!text) {
    return;
  }

  if (written.isOver && !text.startsWith("\n")) {
    written.pieces.push("\n");
    written.line += 1;
  }

  written.isOver = false;
  written.pieces.push(text);
  written.line += text.split("\n").length - 1;
}

function endLine(written: Written): void {
  if (written.isOver) {
    written.isOver = false;
    write(written, "\n");
  }
}

function writeCode(node: Nodes, written: Written): void {
  if (node.type === "text") {
    write(written, node.value);
    return;
  }

  if (!isElement(node)) {
    return;
  }

  if (node.tagName === "br") {
    write(written, "\n");
    return;
  }

  if (NOT_CODE.has(node.tagName) || isNumbers(node)) {
    return;
  }

  const classes = getClasses(node);
  const isLine = LINE.test(classes) || node.properties.dataLine !== undefined;
  const isOwn = isLine || OWN_LINE.has(node.tagName);

  if (isOwn) {
    endLine(written);
  }

  if (isLine && (LIT.test(classes) || node.properties.dataHighlightedLine !== undefined)) {
    written.lit.push(written.line);
  }

  const start = written.pieces.length;

  for (const child of node.children) {
    writeCode(child, written);
  }

  if (isOwn) {
    const last = written.pieces.length > start ? written.pieces.at(-1) : undefined;
    written.isOver = !last?.endsWith("\n");
  }
}

function readLanguage(elements: readonly Element[]): string {
  const named = elements
    .map(({ properties }) => properties.dataLanguage ?? properties.dataLang ?? properties.language)
    .find((name) => typeof name === "string" && name);

  const inClass = elements
    .map((element) => LANGUAGE_CLASS.exec(getClasses(element))?.groups?.name)
    .find(Boolean);

  return String(named ?? inClass ?? "").toLowerCase();
}

/** Kept by element: every block of a page asks about the boxes it shares with the others. */
const counts = new WeakMap<Nodes, number>();

function countCode(node: Nodes): number {
  if (isElement(node) && node.tagName === "pre") {
    return 1;
  }

  if (!("children" in node)) {
    return 0;
  }

  const count = counts.get(node) ?? node.children.reduce((sum, child) => sum + countCode(child), 0);

  counts.set(node, count);
  return count;
}

function toFileName(text: string): string {
  const name = text.trim();
  return name.length <= MOST_NAME && FILE.test(name) ? name : "";
}

/** The name over a block: on the block itself, or alone in the bar drawn around it. */
function readName(pre: Element, around: readonly Element[]): string {
  const inside = pre.children.filter((child) => isElement(child));
  const near = around.slice(-NEAR).toReversed();

  const said = [pre, ...inside, ...near].flatMap(({ properties }) =>
    NAME_ATTRIBUTES.map((attribute) => properties[attribute]),
  );

  const attribute = said
    .map((name) => (typeof name === "string" ? toFileName(name) : ""))
    .find(Boolean);

  if (attribute) {
    return attribute;
  }

  for (const box of near) {
    if (countCode(box) > 1) {
      return "";
    }

    const name = toFileName(
      getText(box, ({ tagName }) => tagName === "pre" || NOT_CODE.has(tagName)),
    );

    if (name) {
      // The name is on the block now, so the bar over it says nothing more.
      box.children = [pre];
      return name;
    }
  }

  return "";
}

export type PageCode = { lang: string | null; meta: string | null; value: string };

/** A block of code as Markdown writes it, with its file and the lines that matter. */
export function readPageCode(pre: Element, around: readonly Element[]): PageCode {
  const inside = pre.children.filter((child): child is Element => isElement(child));
  const written: Written = { isOver: false, line: 1, lit: [], pieces: [] };

  for (const child of pre.children satisfies ElementContent[]) {
    writeCode(child, written);
  }

  const text = written.pieces.join("").replaceAll("\u00A0", " ").trimEnd();
  const value = text.replace(/^\n+/u, "");
  const lit = written.lit.map((line) => line - (text.length - value.length));

  const name = readName(pre, around);
  const language = readLanguage([pre, ...inside, ...around.slice(-NEXT_TO).toReversed()]);

  const meta = [
    name && `title="${name.replaceAll('"', "")}"`,
    lit.length > 0 && `{${lit.join(",")}}`,
  ].filter(Boolean);

  return {
    // A name with nothing before it would be read as the language.
    lang: language || (meta.length > 0 ? "text" : null),
    meta: meta.join(" ") || null,
    value,
  };
}
