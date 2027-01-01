import { type DefaultTreeAdapterMap, serializeOuter } from "parse5";
import { listElements, readAttribute } from "../../../library/products/page-tags";
import { parsePage } from "../../../library/products/parse-page";

type Element = DefaultTreeAdapterMap["element"];

/** A site repeats these on every page, so a new menu entry would read as a change to all of them. */
const AROUND = new Set([
  "aside",
  "dialog",
  "footer",
  "form",
  "iframe",
  "nav",
  "noscript",
  "script",
  "style",
  "svg",
  "template",
]);

/** Docs tools put a warning or a tip in an `<aside>` of its own, among the words it's about. */
const NOTE = /\b(?:admonition|callout|caution|danger|important|info|note|tip|warning)\b/iu;

const isNote = (element: Element) =>
  element.tagName === "aside" &&
  NOTE.test(
    ["aria-label", "class", "role"].map((name) => readAttribute(element, name) ?? "").join(" "),
  );

function isElement(node: DefaultTreeAdapterMap["childNode"]): node is Element {
  return "tagName" in node;
}

function isAround({ child, isBody }: { child: Element; isBody: boolean }): boolean {
  return (
    (AROUND.has(child.tagName) && !isNote(child)) ||
    readAttribute(child, "aria-hidden") === "true" ||
    (isBody && child.tagName === "header")
  );
}

function dropAround({ elements, isBody }: { elements: readonly Element[]; isBody: boolean }): void {
  for (const element of elements) {
    element.childNodes = element.childNodes.filter(
      (child) => !isElement(child) || !isAround({ child, isBody }),
    );
  }
}

/** What the page is for, without the menus around it: its `<main>`, else its one article. */
export function findContent(elements: readonly Element[]): Element | undefined {
  const articles = elements.filter((element) => element.tagName === "article");

  return (
    elements.find(
      (element) => element.tagName === "main" || readAttribute(element, "role") === "main",
    ) ??
    (articles.length === 1 ? articles[0] : undefined) ??
    elements.find((element) => element.tagName === "body")
  );
}

/** The page's own words, without the menus around them. */
export function toArticleHtml(html: string): string {
  const content = findContent(listElements(parsePage(html)));

  if (!content) {
    return html;
  }

  dropAround({ elements: listElements(content), isBody: content.tagName === "body" });
  return `<!doctype html><html><body>${serializeOuter(content)}</body></html>`;
}
