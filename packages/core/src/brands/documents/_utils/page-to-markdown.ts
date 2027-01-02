import { type Element, type Nodes, type Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { type Handle, defaultHandlers, toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { toArticleHtml } from "../../../library/sources/article-html";
import { type PageCode, readPageCode } from "./page-code";

/** Drawn smaller than this, it's an icon beside a word. */
const LEAST_DRAWN = 80;
/** Deeper than any page someone wrote, and past what can be read without running out of room. */
const DEEPEST = 400;
const PICTURE_ADDRESS = /\.(?:avif|gif|jpe?g|png|webp)(?:$|[?#])/iu;
const MOVES_OR_SCALES = /\.(?:gif|svg)(?:$|[?#])/iu;
const PIXELS = /^\s*(?<pixels>[\d.]+)(?:px)?\s*$/u;
const STYLE_WIDTH = /(?:^|[;\s])width:\s*(?<pixels>[\d.]+)px/u;

/** Docs tools put these around a heading's link and inside long names. */
const UNSEEN = /[\u200B\u2060\uFEFF]/gu;

const isElement = (node: Nodes): node is Element => node.type === "element";

function toFullUrl(address: unknown, base: string): string | null {
  const text = typeof address === "string" ? address.trim() : "";

  if (!text || !URL.canParse(text, base)) {
    return null;
  }

  const url = new URL(text, base);

  if (url.protocol === "http:") {
    url.protocol = "https:";
  }

  return url.protocol === "https:" ? url.toString() : null;
}

function toPictureUrl(address: unknown, base: string): string | null {
  const url = toFullUrl(address, base);
  return url && !MOVES_OR_SCALES.test(new URL(url).pathname) ? url : null;
}

function readDensity(entry: string): number {
  return Number(/\s(?<size>[\d.]+)[wx]$/u.exec(entry)?.groups?.size ?? 1);
}

function readLargest(srcset: unknown): string | undefined {
  const written = Array.isArray(srcset) ? srcset.join(", ") : srcset;
  const entries = typeof written === "string" ? written.split(/,\s+/u) : [];

  const [largest] = entries
    .map((entry) => entry.trim())
    .filter(Boolean)
    .toSorted((one, other) => readDensity(other) - readDensity(one));

  return largest?.split(/\s/u)[0];
}

function isIcon({ properties: { height, style, width } }: Element): boolean {
  const styled = STYLE_WIDTH.exec(typeof style === "string" ? style : "")?.groups?.pixels;

  return [height, styled, width]
    .map((side) => PIXELS.exec(String(side ?? ""))?.groups?.pixels)
    .some((side) => side !== undefined && Number(side) < LEAST_DRAWN);
}

function readPicture({ image, link, url }: { image: Element; link?: Element; url: string }) {
  if (isIcon(image)) {
    return null;
  }

  const { dataSrc, dataSrcSet, src, srcSet } = image.properties;
  const opens = link?.properties.href;

  const larger =
    typeof opens === "string" && PICTURE_ADDRESS.test(opens) ? toPictureUrl(opens, url) : null;

  return (
    larger ??
    [readLargest(srcSet ?? dataSrcSet), dataSrc, src]
      .map((address) => toPictureUrl(address, url))
      .find((address) => address !== null) ??
    null
  );
}

/** Where a node's reading is. The converter works on a copy of the page, so the node itself says. */
const PLACE = "dataPlace";

type Found = { code: PageCode[]; pictures: string[] };

const readPlace = ({ properties }: Element) => Number(properties[PLACE] ?? -1);

/** What each block and picture is, which depends on what's around it. */
function findInPlace(root: Root, url: string): Found {
  const found: Found = { code: [], pictures: [] };
  const pending: { around: Element[]; node: Nodes }[] = [{ around: [], node: root }];

  for (let place = pending.pop(); place; place = pending.pop()) {
    const { around, node } = place;

    if (around.length > DEEPEST) {
      throw new Error("A page is nested too deep to read");
    }

    if (isElement(node) && node.tagName === "pre") {
      node.properties[PLACE] = found.code.push(readPageCode(node, around)) - 1;
    } else if (isElement(node) && node.tagName === "img") {
      const link = around.findLast(({ tagName }) => tagName === "a");
      const picture = readPicture({ image: node, link, url });

      if (picture) {
        node.properties[PLACE] = found.pictures.push(picture) - 1;
      }
    } else if ("children" in node) {
      const inside = isElement(node) ? [...around, node] : around;

      // One at a time: spreading a directory's 100,000 siblings into `push` overflows the stack.
      for (const child of node.children) {
        pending.push({ around: inside, node: child });
      }
    }
  }

  return found;
}

const toAlt = ({ properties: { alt } }: Element) =>
  typeof alt === "string" ? alt.trim().replaceAll(/\s+/gu, " ") : "";

function toHandlers({ code, pictures }: Found, url: string): Record<string, Handle> {
  return {
    // A linked picture is the picture, and a link that only moves within the page is its words.
    a: (state, node: Element) => {
      const { href } = node.properties;

      const address =
        typeof href === "string" && !href.startsWith("#") ? toFullUrl(href, url) : null;

      const children = state.all(node);

      if (!address || children.some((child) => child.type === "image")) {
        return children;
      }

      return defaultHandlers.a(state, { ...node, properties: { href: address } });
    },
    // Some sites put a picture in a button that opens it larger.
    button: (state, node: Element) => state.all(node).filter((child) => child.type === "image"),
    img: (_state, node: Element) => {
      const picture = pictures[readPlace(node)];
      return picture ? { alt: toAlt(node), type: "image", url: picture } : [];
    },
    pre: (_state, node: Element) => ({ ...(code[readPlace(node)] ?? { value: "" }), type: "code" }),
  };
}

/** A page's own words, without the menus around them, as its writer would have typed them. */
export function toPageMarkdown({ html, url }: { html: string; url: string }): string {
  const root = fromHtml(toArticleHtml(html));

  const tree = toMdast(root, {
    handlers: toHandlers(findInPlace(root, url), url),
    nodeHandlers: { comment: () => [] },
  });

  return toMarkdown(tree, {
    bullet: "-",
    extensions: [gfmToMarkdown({ tablePipeAlign: false })],
    fences: true,
    rule: "-",
  })
    .replaceAll(UNSEEN, "")
    .trim();
}
