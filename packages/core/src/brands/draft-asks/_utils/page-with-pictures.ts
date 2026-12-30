import { type DefaultTreeAdapterMap, parse } from "parse5";
import { listElements, readAttribute } from "../../../library/products/page-tags";
import { toArticleHtml } from "../../documents/_utils/article-html";

type Element = DefaultTreeAdapterMap["element"];
type Node = DefaultTreeAdapterMap["childNode"];

/** Far past any lesson's ten screens, and few enough to look at well. */
const MOST_PICTURES = 24;
const MOST_WORDS = 30_000;
/** Drawn smaller than this, it's an icon beside a word. */
const LEAST_DRAWN = 80;

const PICTURE_ADDRESS = /\.(?:avif|gif|jpe?g|png|webp)(?:$|[?#])/iu;
const MOVES_OR_SCALES = /\.(?:gif|svg)(?:$|[?#])/iu;

const BLOCKS = new Set([
  "article",
  "blockquote",
  "br",
  "dd",
  "div",
  "dt",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "td",
  "tr",
  "ul",
]);

/** Its address on the web over https, or null for anything else, such as a picture in the page itself. */
function toPictureUrl({ base, src }: { base: string; src: string | undefined }): string | null {
  const address = src?.trim();

  if (!address || !URL.canParse(address, base)) {
    return null;
  }

  const url = new URL(address, base);

  if (url.protocol === "http:") {
    url.protocol = "https:";
  }

  return url.protocol === "https:" && !MOVES_OR_SCALES.test(url.pathname) ? url.toString() : null;
}

function readDensity(entry: string): number {
  return Number(/\s(?<size>[\d.]+)[wx]$/u.exec(entry)?.groups?.size ?? 1);
}

/** The sharpest file a picture is offered in. */
function readLargest(srcset: string | undefined): string | undefined {
  const [largest] = (srcset ?? "")
    .split(/,\s+/u)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .toSorted((a, b) => readDensity(b) - readDensity(a));

  return largest?.split(/\s/u)[0];
}

const PIXELS = /^\s*(?<pixels>[\d.]+)(?:px)?\s*$/u;
const STYLE_WIDTH = /(?:^|[;\s])width:\s*(?<pixels>[\d.]+)px/u;

function isIcon(image: Element): boolean {
  const sides = [
    PIXELS.exec(readAttribute(image, "width") ?? ""),
    PIXELS.exec(readAttribute(image, "height") ?? ""),
    STYLE_WIDTH.exec(readAttribute(image, "style") ?? ""),
  ];

  return sides.some((side) => side !== null && Number(side.groups?.pixels) < LEAST_DRAWN);
}

export type PagePicture = {
  /** What a press on it opens, which can be the same picture larger or a page about it. */
  opens: string | null;
  url: string;
};

function readPicture({
  base,
  image,
  link,
}: {
  base: string;
  image: Element;
  link?: Element;
}): PagePicture | null {
  if (isIcon(image)) {
    return null;
  }

  const sources = [
    readLargest(readAttribute(image, "srcset") ?? readAttribute(image, "data-srcset")),
    readAttribute(image, "data-src"),
    readAttribute(image, "src"),
  ];

  const url = sources.map((src) => toPictureUrl({ base, src })).find((address) => address !== null);

  const opens = link && readAttribute(link, "href");

  return url
    ? {
        opens: opens && PICTURE_ADDRESS.test(opens) ? toPictureUrl({ base, src: opens }) : null,
        url,
      }
    : null;
}

type Place = { link?: Element; node: Node };

/**
 * A page's words in order, with `[picture 1]` where its first picture sits, and the pictures'
 * addresses. A walk, not recursion, so a page nested thousands deep reads like any other.
 */
export function readPageWithPictures({ html, url }: { html: string; url: string }): {
  pictures: PagePicture[];
  text: string;
} {
  const parts: string[] = [];
  const pictures: PagePicture[] = [];
  const [root] = listElements(parse(toArticleHtml(html)));
  const pending: Place[] = root ? [{ node: root }] : [];

  for (let place = pending.pop(); place; place = pending.pop()) {
    const { link, node } = place;

    if (node.nodeName === "#text" && "value" in node) {
      parts.push(node.value.replaceAll(/\s+/gu, " "));
    }

    if ("tagName" in node) {
      if (BLOCKS.has(node.tagName)) {
        parts.push("\n");
      }

      const picture = node.tagName === "img" ? readPicture({ base: url, image: node, link }) : null;

      const known = pictures.findIndex(({ url: address }) => address === picture?.url);

      if (picture && (known !== -1 || pictures.length < MOST_PICTURES)) {
        const number = known === -1 ? pictures.push(picture) : known + 1;
        parts.push(`\n[picture ${number}]\n`);
      }

      const inside = node.tagName === "a" ? node : link;

      // One at a time: spreading a directory's 100,000 siblings into `push` overflows the stack.
      for (const child of node.childNodes.toReversed()) {
        pending.push({ link: inside, node: child });
      }
    }
  }

  const text = parts
    .join("")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");

  return { pictures, text: text.slice(0, MOST_WORDS) };
}
