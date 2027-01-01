import { type DefaultTreeAdapterMap } from "parse5";
import { parsePage } from "./parse-page";
import { isSamePage } from "./site-addresses";

const SIZE = /^(?<width>\d+)x\d+$/iu;
const SVG = /\.svg(?:$|\?)/iu;

/** A scalable icon draws at any size, so it ranks above every bitmap. */
const SCALABLE = 10_000;

type Element = DefaultTreeAdapterMap["element"];

/** What the site's owner writes to say what a page is, never an entry or a comment on it. */
type PageHeading = { description: string; title: string; topHeading: string };

export type PageTags = {
  heading: PageHeading;
  /** Absolute addresses of the page's links, without their fragment. */
  links: string[];
  /** Each link with the words that name it: its own, or the nearest heading's for a link with none. */
  namedLinks: { name: string; url: string }[];
  imageUrl: string | null;
  /** The same page as Markdown, where it says it has one. */
  markdownUrl: string | null;
  /** The name the site gives itself in its share tags (`og:site_name`). */
  siteName: string | null;
  /** Characters of body text a reader sees, up to 2,000; a script-drawn shell has almost none. */
  textLength: number;
};

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const SPACES = /\s+/gu;
const MAX_FIELD_LENGTH = 300;
/** Nodes one short field may walk: a link's name or a heading never needs more. */
const MAX_FIELD_NODES = 2000;
/** Body text read to tell a readable page from a shell; more never changes the answer. */
const MAX_BODY_TEXT = 2000;

function toAbsoluteUrl({ base, href }: { base: string; href: string | undefined }): string | null {
  if (!href || !URL.canParse(href.trim(), base)) {
    return null;
  }

  const url = new URL(href.trim(), base);

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }

  url.hash = "";
  return url.toString();
}

/**
 * The elements from `root` down, in document order. A template's content and a script's text aren't
 * child elements in the parsed tree, so what no visitor can follow is never listed.
 */
export function listElements(root: DefaultTreeAdapterMap["parentNode"]): Element[] {
  const elements: Element[] = [];
  const pending: DefaultTreeAdapterMap["parentNode"][] = [root];

  for (let node = pending.pop(); node; node = pending.pop()) {
    if ("tagName" in node) {
      elements.push(node);
    }

    const children = node.childNodes.filter((child): child is Element => "tagName" in child);
    // One at a time: spreading a directory's 100,000 siblings into `push` overflows the stack.
    for (const child of children.toReversed()) {
      pending.push(child);
    }
  }

  return elements;
}

type Node = DefaultTreeAdapterMap["childNode"];

/**
 * The text a reader sees under `element`, up to `limit` characters and `maxNodes` nodes. A walk, not
 * recursion, so a page nested thousands deep reads like any other, and a short field never walks a
 * huge subtree.
 */
function readText(
  element: Element | undefined,
  {
    limit = MAX_FIELD_LENGTH,
    maxNodes = MAX_FIELD_NODES,
  }: { limit?: number; maxNodes?: number } = {},
): string {
  const parts: string[] = [];
  const pending: Node[] = element ? [element] : [];
  let length = 0;
  let visited = 0;

  for (
    let node = pending.pop();
    node && length < limit && visited < maxNodes;
    node = pending.pop()
  ) {
    visited += 1;

    const text = node.nodeName === "#text" && "value" in node ? collapse(node.value) : "";

    if (text) {
      parts.push(text);
      length += text.length + 1;
    }

    if ("childNodes" in node && node.nodeName !== "script" && node.nodeName !== "style") {
      // One at a time: spreading a directory's 100,000 siblings into `push` overflows the stack.
      for (const child of node.childNodes.toReversed()) {
        pending.push(child);
      }
    }
  }

  return parts.join(" ").slice(0, limit);
}

/** A page's indentation is whitespace a reader never sees, so it never counts as text. */
function collapse(text: string): string {
  return text.replaceAll(SPACES, " ").trim();
}

/**
 * Names each link by its own words (text, label, title, an image's alt); a link with none, such as
 * an icon, takes the nearest heading before it. A link never takes a heading when it names itself, so
 * a section's other links don't pass for the product it's about.
 */
function nameLinks({
  elements,
  resolve,
}: {
  elements: Element[];
  resolve: (href: string | undefined) => string | null;
}): PageTags["namedLinks"] {
  let heading = "";

  return elements.flatMap((element) => {
    if (HEADINGS.has(element.tagName)) {
      heading = readText(element);
    }

    const url = element.tagName === "a" ? resolve(readAttribute(element, "href")) : null;

    if (!url) {
      return [];
    }

    const own = [
      readText(element),
      readAttribute(element, "aria-label"),
      readAttribute(element, "title"),
      ...element.childNodes.flatMap((child) =>
        "tagName" in child && child.tagName === "img" ? [readAttribute(child, "alt")] : [],
      ),
    ]
      .filter(Boolean)
      .join(" ");

    return [{ name: own || heading, url }];
  });
}

function readHeading(elements: Element[]): PageHeading {
  const description = elements.find(
    (element) =>
      element.tagName === "meta" && readAttribute(element, "name")?.toLowerCase() === "description",
  );

  return {
    description: description
      ? (readAttribute(description, "content") ?? "").trim().slice(0, MAX_FIELD_LENGTH)
      : "",
    title: readText(elements.find((element) => element.tagName === "title")),
    topHeading: readText(elements.find((element) => element.tagName === "h1")),
  };
}

export function readAttribute(element: Element, name: string): string | undefined {
  return element.attrs.find((attribute) => attribute.name === name)?.value;
}

function hasToken(element: Element, { name, token }: { name: string; token: string }): boolean {
  return (readAttribute(element, name) ?? "").toLowerCase().split(/\s+/u).includes(token);
}

function rankIcon(element: Element): number {
  const href = readAttribute(element, "href") ?? "";

  if (readAttribute(element, "type") === "image/svg+xml" || SVG.test(href)) {
    return SCALABLE;
  }

  const sizes = (readAttribute(element, "sizes") ?? "").split(/\s+/u);
  return Math.max(0, ...sizes.map((size) => Number(SIZE.exec(size)?.groups?.width ?? 0)));
}

function openPage({ html, url }: { html: string; url: string }) {
  const elements = listElements(parsePage(html));
  const byName = (name: string) => elements.filter((element) => element.tagName === name);

  const baseHref = byName("base")
    .map((element) => readAttribute(element, "href"))
    .find(Boolean);

  const base = toAbsoluteUrl({ base: url, href: baseHref }) ?? url;
  const resolve = (href: string | undefined) => toAbsoluteUrl({ base, href });

  const readMeta = (attribute: "name" | "property", value: string) => {
    const tag = byName("meta").find(
      (meta) => readAttribute(meta, attribute)?.toLowerCase() === value,
    );

    return tag ? readAttribute(tag, "content")?.trim() : undefined;
  };

  return { byName, elements, readMeta, resolve };
}

/** From the parsed document, as a browser builds it, so a link it wouldn't show never counts. */
export function readPageTags({ html, url }: { html: string; url: string }): PageTags {
  const { byName, elements, readMeta, resolve } = openPage({ html, url });

  const links = byName("a").flatMap((anchor) => resolve(readAttribute(anchor, "href")) ?? []);

  return {
    heading: readHeading(elements),
    imageUrl: resolve(readMeta("property", "og:image")),
    links: [...new Set(links)],
    markdownUrl: resolve(
      byName("link")
        .filter((link) => readAttribute(link, "type")?.toLowerCase() === "text/markdown")
        .map((link) => readAttribute(link, "href"))
        .find(Boolean),
    ),
    namedLinks: nameLinks({ elements, resolve }),
    siteName: readMeta("property", "og:site_name")?.slice(0, MAX_FIELD_LENGTH) || null,
    textLength: readText(
      elements.find((element) => element.tagName === "body"),
      { limit: MAX_BODY_TEXT, maxNodes: Number.POSITIVE_INFINITY },
    ).length,
  };
}

export type PageIcons = {
  /** The picture in the first link to the home page that has one, where a header puts its logo. */
  homeLinkImage: string | null;
  /** The icon for a phone's home screen first, then the others from the largest. */
  icons: string[];
  manifestUrl: string | null;
  /** The color the site gives a browser's bar (`theme-color`), as written. */
  themeColor: string | null;
};

/** One pass, whatever the page nests: a parent is listed before its children. */
function findHomeLinkImage(
  elements: Element[],
  isHome: (link: Element) => boolean,
): Element | undefined {
  const inside = new Set<unknown>();

  return elements.find((element) => {
    if (inside.has(element.parentNode) || (element.tagName === "a" && isHome(element))) {
      inside.add(element);
    }

    return element.tagName === "img" && inside.has(element);
  });
}

/** The pictures a site declares for itself: what a phone or a browser's tab draws it with. */
export function readPageIcons({ html, url }: { html: string; url: string }): PageIcons {
  const { byName, elements, readMeta, resolve } = openPage({ html, url });
  const links = byName("link");

  const listIcons = (rel: string) =>
    links
      .filter((link) => hasToken(link, { name: "rel", token: rel }))
      .toSorted((first, second) => rankIcon(second) - rankIcon(first));

  const icons = [
    ...listIcons("apple-touch-icon"),
    ...listIcons("apple-touch-icon-precomposed"),
    ...listIcons("icon"),
  ].flatMap((link) => resolve(readAttribute(link, "href")) ?? []);

  const homeImage = findHomeLinkImage(elements, (link) => {
    const href = readAttribute(link, "href");
    // One that jumps within the page (`#gallery`) isn't a way home.
    const target = href?.includes("#") ? null : resolve(href);
    return target !== null && [url, new URL(url).origin].some((home) => isSamePage(target, home));
  });

  const manifest = links.find((link) => hasToken(link, { name: "rel", token: "manifest" }));

  return {
    homeLinkImage: homeImage ? resolve(readAttribute(homeImage, "src")) : null,
    icons: [...new Set(icons)],
    manifestUrl: manifest ? resolve(readAttribute(manifest, "href")) : null,
    themeColor: readMeta("name", "theme-color") || null,
  };
}

const MAX_READER_TEXT_NODES = 50_000;

/** Elements a browser starts a new line for. */
const LINE_ELEMENTS = new Set([
  ...HEADINGS,
  "address",
  "article",
  "aside",
  "blockquote",
  "br",
  "button",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "td",
  "th",
  "tr",
  "ul",
]);

const LINE_BREAK = "\n";

const UNREAD_ELEMENTS: ReadonlySet<string> = new Set(["head", "noscript", "script", "style"]);

/** What a reader sees of a piece of HTML, up to `limit` characters, each line of it on its own. */
export function readHtmlLines({ html, limit }: { html: string; limit: number }): string {
  const parts: string[] = [];

  const pending: (Node | typeof LINE_BREAK)[] = [parsePage(html)].flatMap(
    (page) => page.childNodes,
  );

  let length = 0;
  let visited = 0;

  for (
    let node = pending.pop();
    node && length < limit && visited < MAX_READER_TEXT_NODES;
    node = pending.pop()
  ) {
    visited += 1;

    if (node === LINE_BREAK) {
      parts.push(LINE_BREAK);
    } else if (node.nodeName === "#text" && "value" in node) {
      const text = node.value.replaceAll(SPACES, " ");
      parts.push(text);
      length += text.length;
    } else if ("childNodes" in node && !UNREAD_ELEMENTS.has(node.nodeName)) {
      const isLine = LINE_ELEMENTS.has(node.nodeName);

      if (isLine) {
        parts.push(LINE_BREAK);
        pending.push(LINE_BREAK);
      }

      // One at a time: spreading a directory's 100,000 siblings into `push` overflows the stack.
      for (const child of node.childNodes.toReversed()) {
        pending.push(child);
      }
    }
  }

  return parts
    .join("")
    .split(LINE_BREAK)
    .map((line) => collapse(line))
    .filter(Boolean)
    .join(LINE_BREAK)
    .slice(0, limit);
}

/** The blocks of structured data (JSON-LD) a page declares, as written. */
export function readStructuredData(html: string): string[] {
  return listElements(parsePage(html)).flatMap((element) => {
    if (element.tagName !== "script" || readAttribute(element, "type") !== "application/ld+json") {
      return [];
    }

    return element.childNodes.flatMap((child) => ("value" in child ? [child.value] : []));
  });
}
