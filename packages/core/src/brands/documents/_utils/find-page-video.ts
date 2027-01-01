import { type Video, readVideoAddress, toPlayerAddress } from "@zoonk/utils/video-address";
import { type DefaultTreeAdapterMap, parse } from "parse5";
import { listElements, readAttribute } from "../../../library/products/page-tags";
import { findContent } from "./article-html";

type Element = DefaultTreeAdapterMap["element"];

/** What names a video in each tag: its player, its file, or the picture a player shows until it's pressed. */
const ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  iframe: ["src", "data-src"],
  img: ["src", "data-src"],
  source: ["src"],
  video: ["src", "poster"],
};

/** Where an id alone plays, by what its tag is called. */
const BY_NAME: readonly { base: string; id: RegExp; name: RegExp }[] = [
  { base: "https://youtu.be/", id: /^[\w-]{11}$/u, name: /youtube/iu },
  { base: "https://vimeo.com/", id: /^\d{6,}$/u, name: /vimeo/iu },
  { base: "https://www.loom.com/share/", id: /^[a-f\d]{32}$/u, name: /loom/iu },
  { base: "https://fast.wistia.net/embed/iframe/", id: /^[a-z\d]{10}$/u, name: /wistia/iu },
  { base: "https://player.mux.com/", id: /^[A-Za-z\d]{40,80}$/u, name: /mux|player|video/iu },
];

const ID_ATTRIBUTES = ["videoid", "playback-id", "media-id"];

function toAddress(name: string, value: string): string {
  const host = BY_NAME.find((one) => one.name.test(name) && one.id.test(value));
  return host ? `${host.base}${value}` : value.replace(/^\/\//u, "https://");
}

const readFirst = (addresses: readonly string[]): Video | null =>
  addresses.map((address) => readVideoAddress(address)).find((video) => video !== null) ?? null;

function findDrawn(elements: readonly Element[]): Video | null {
  const content = findContent(elements);

  const addresses = (content ? listElements(content) : []).flatMap((element: Element) =>
    [...ID_ATTRIBUTES, ...(ATTRIBUTES[element.tagName] ?? [])].flatMap((attribute) => {
      const value = readAttribute(element, attribute);
      return value ? toAddress(element.tagName, value) : [];
    }),
  );

  return readFirst(addresses);
}

/** `<YouTube id="…" />` or `<iframe src="…">`, as a docs page's own file has it. */
const WRITTEN =
  /<(?<name>iframe|source|video|[A-Z][\w.]{0,40})\s(?:[^<>]{0,400}?\s)?(?:id|playbackId|src|url|videoId)=["'](?<value>[^"'<>\s]{6,500})["']/gu;

const findWritten = (source: string): Video | null =>
  readFirst(
    [...source.matchAll(WRITTEN)].map(({ groups }) =>
      toAddress(groups?.name ?? "", groups?.value ?? ""),
    ),
  );

/** A page whose scripts draw it has its own file in them. */
const readScripts = (elements: readonly Element[]) =>
  elements
    .filter(({ tagName }) => tagName === "script")
    .flatMap(({ childNodes }) => childNodes.map((node) => ("value" in node ? node.value : "")))
    .join("\n")
    .replaceAll(String.raw`\u003c`, "<")
    .replaceAll(String.raw`\u003e`, ">")
    .replaceAll(String.raw`\"`, '"');

/**
 * The player of the first video among a page's own words, which its Markdown often leaves out. A
 * link to one is often to another company's, so only what plays on the page counts.
 */
export function findPageVideo({ html, text }: { html: string; text: string }): string | null {
  const elements = listElements(parse(html));
  const video = findDrawn(elements) ?? findWritten(text) ?? findWritten(readScripts(elements));
  return video && toPlayerAddress({ ...video, end: null, start: null });
}
