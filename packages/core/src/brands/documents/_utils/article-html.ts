import { type DefaultTreeAdapterMap, parse, serializeOuter } from "parse5";
import { listElements, readAttribute } from "../../../library/products/page-tags";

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

function isElement(node: DefaultTreeAdapterMap["childNode"]): node is Element {
  return "tagName" in node;
}

function isAround({ child, isBody }: { child: Element; isBody: boolean }): boolean {
  return (
    AROUND.has(child.tagName) ||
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

/** The page's own words, without the menus around them: its `<main>`, else its one article. */
export function toArticleHtml(html: string): string {
  const elements = listElements(parse(html));
  const articles = elements.filter((element) => element.tagName === "article");

  const content =
    elements.find(
      (element) => element.tagName === "main" || readAttribute(element, "role") === "main",
    ) ??
    (articles.length === 1 ? articles[0] : undefined) ??
    elements.find((element) => element.tagName === "body");

  if (!content) {
    return html;
  }

  dropAround({ elements: listElements(content), isBody: content.tagName === "body" });
  return `<!doctype html><html><body>${serializeOuter(content)}</body></html>`;
}
