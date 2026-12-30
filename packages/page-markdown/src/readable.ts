import { type Element, type ElementContent } from "hast";
import { element, findAll, getAttribute, getText, isElement, text } from "./html";

/** Drawn, pressed or typed in, never read. */
const NOT_TEXT = new Set([
  "audio",
  "button",
  "canvas",
  "dialog",
  "form",
  "iframe",
  "img",
  "input",
  "label",
  "nav",
  "noscript",
  "picture",
  "script",
  "select",
  "style",
  "svg",
  "template",
  "textarea",
  "video",
]);

/** Hidden from everyone or from screen readers, an example screen, or what the page asks to leave out. */
function isLeftOut({ properties, tagName }: Element): boolean {
  return (
    NOT_TEXT.has(tagName) ||
    (properties.hidden !== undefined && properties.hidden !== "until-found") ||
    properties.inert !== undefined ||
    properties.ariaHidden === "true" ||
    properties.role === "radiogroup" ||
    properties.dataSlot === "scene" ||
    properties.dataMarkdown === "skip"
  );
}

/** A slider says where it stands: “Lessons completed in a month: 10 completed lessons”. */
function readSlider(node: Element): Element | null {
  const name = getAttribute(node, "ariaLabel");
  const value = getAttribute(node, "ariaValueText");

  return node.properties.type === "range" && name && value
    ? element("p", [text(`${name}: ${value}`)])
    : null;
}

const JOINED = /[\p{L}\p{N}\p{P}\p{Sc}]/u;
const STARTS_WORD = /[\p{L}\p{N}\p{Sc}]/u;
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * Two pieces side by side with no space between them are apart on the page because of its layout, as
 * a price and “a month” are. A word glued to a text's own markup, such as a link and its full stop,
 * stays glued.
 */
function getGap(before: ElementContent, after: ElementContent): ElementContent | null {
  const last = getText(before).at(-1) ?? "";
  const next = getText(after).at(0) ?? "";
  const areJoined = JOINED.test(last) && STARTS_WORD.test(next);

  if (!areJoined || !isElement(after) || (NO_SPACES.test(last) && NO_SPACES.test(next))) {
    return null;
  }

  if (isElement(before)) {
    return text(" ");
  }

  // A line of its own under the words before it.
  return after.tagName === "span" ? element("br", []) : null;
}

function addGaps(children: ElementContent[]): ElementContent[] {
  return children.flatMap((child, index) => {
    const before = children[index - 1];
    const gap = before && getGap(before, child);
    return gap ? [gap, child] : [child];
  });
}

/** Its words on one line, for a heading or a link's name, where the page may color a part of them. */
function toLine(node: Element): ElementContent[] {
  const words = (item: ElementContent): string => {
    if (!isElement(item)) {
      return getText(item);
    }

    return item.tagName === "br" ? " " : item.children.map((child) => words(child)).join("");
  };

  return [text(words(node).replaceAll(/\s+/gu, " ").trim())];
}

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const BLOCKS = new Set(["div", "p", ...HEADINGS]);

/** A question to open, drawn closed or not: the question over its answer. */
function readDetails(node: Element): ElementContent[] {
  return node.children.map((child) =>
    isElement(child) && child.tagName === "summary" ? element("h3", toLine(child)) : child,
  );
}

/** A name and what stands beside it: “Each completed lesson: $0.10 (Once per person)”. */
function readTerms(node: Element): Element {
  const items = findAll(node, ({ tagName }) => tagName === "dt" || tagName === "dd");

  const rows = items.flatMap(({ tagName }, index) => {
    if (tagName === "dd") {
      return [];
    }

    const after = items.slice(index + 1);
    const end = after.findIndex((item) => item.tagName === "dt");
    return [[items[index], ...(end === -1 ? after : after.slice(0, end))]];
  });

  return element(
    "ul",
    rows.map((row) => {
      const [name, value, ...notes] = row.map((item) => (item ? getText(item).trim() : ""));

      return element("li", [
        text([`${name}: ${value}`, ...notes.map((note) => `(${note})`)].join(" ")),
      ]);
    }),
  );
}

/** Every piece of text in a card, one per block or span that holds words. */
function getCardLines(node: Element): string[] {
  const parts = node.children.filter((child) => getText(child).trim());
  const isOne = parts.length === 1 && isElement(parts[0]);

  if (isOne) {
    return isElement(parts[0]) ? getCardLines(parts[0]) : [];
  }

  const hasBlocks = parts.some((child) => isElement(child) && BLOCKS.has(child.tagName));

  return hasBlocks
    ? parts.flatMap((child) => (isElement(child) ? getText(element("p", toLine(child))) : []))
    : [getText(element("p", toLine(node)))];
}

function isHeadline({ properties }: Element): boolean {
  return properties.dataSlot === "headline";
}

function isCard(node: ElementContent | undefined): node is Element {
  return (
    isElement(node) &&
    node.tagName === "a" &&
    findAll(node, ({ tagName }) => BLOCKS.has(tagName)).length > 0
  );
}

/** A poster: its title, which links to the page it opens, then the line under it. */
function readCard(node: Element): Element {
  const [title = "", ...notes] = getCardLines(node);
  const href = getAttribute(node, "href");

  return element("li", [
    href ? element("a", [text(title)], { href }) : text(title),
    ...(notes.length > 0 ? [text(`: ${notes.join(" ")}`)] : []),
  ]);
}

/** Cards in a row are a list. */
function groupCards(children: ElementContent[]): ElementContent[] {
  return children.flatMap<ElementContent>((child, index) => {
    if (!isCard(child)) {
      return [child];
    }

    if (isCard(children[index - 1])) {
      return [];
    }

    const row = children.slice(index);
    const end = row.findIndex((item) => !isCard(item));
    const cards = (end === -1 ? row : row.slice(0, end)).filter((item) => isCard(item));

    return [
      element(
        "ul",
        cards.map((card) => readCard(card)),
      ),
    ];
  });
}

function isEmpty(node: ElementContent): boolean {
  return (
    isElement(node) && !["br", "hr", "td", "th"].includes(node.tagName) && !getText(node).trim()
  );
}

/**
 * What a person reads in a part of a page, as plain HTML: its words once and in order, with cards,
 * prices and questions as lists and headings. `isAction` tells a link that does something, such as
 * a start button, from one that leads to something to read.
 */
export function getReadable(
  children: ElementContent[],
  isAction: (href: string) => boolean,
): ElementContent[] {
  const read = (node: ElementContent): ElementContent[] => {
    if (!isElement(node)) {
      return node.type === "text" ? [node] : [];
    }

    const slider = readSlider(node);

    if (slider) {
      return [slider];
    }

    if (isLeftOut(node) || (node.tagName === "a" && isAction(getAttribute(node, "href") ?? "#"))) {
      return [];
    }

    const inside = { ...node, children: getReadable(node.children, isAction) };

    if (isEmpty(inside)) {
      return [];
    }

    if (inside.tagName === "details") {
      return readDetails(inside);
    }

    if (inside.tagName === "dl") {
      return [readTerms(inside)];
    }

    if (inside.tagName === "li" && findAll(inside, isHeadline).length > 0) {
      return [readCard(inside)];
    }

    if (inside.tagName === "figcaption") {
      return [element("p", [element("em", toLine(inside))])];
    }

    return HEADINGS.has(inside.tagName) || isHeadline(inside)
      ? [{ ...inside, children: toLine(inside) }]
      : [inside];
  };

  return addGaps(groupCards(children.flatMap((child) => read(child))));
}
