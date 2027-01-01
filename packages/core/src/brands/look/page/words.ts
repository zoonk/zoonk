import { cssNumber } from "../../../library/drawings/page/scripts/css";
import { type Painted } from "./colors";

/** How far down a page says what its company looks like. */
export const DEEPEST = 6000;

const SMALLEST_BOX = 1;
const BARELY_SEEN = 0.05;
const HALF_SEEN = 0.5;
/** Painted enough to hide what's behind it. */
export const SOLID = 0.9;
const SHORTEST_WORD = 2;

/** What a site lays over its own page. */
export const OVERLAYS =
  "[role=dialog],[aria-modal=true],dialog,[id*=ookie i],[class*=ookie-banner i],[class*=onsent i],[id*=onsent i],[id*=onetrust i],[id*=ybot i],[aria-label*=ookie i]";

const FRAME = "nav,footer,header,[role=navigation],[role=banner],[role=contentinfo]";
const UNREAD = "script,style,noscript,template,svg";

type Paint = (value: string) => Painted;

export type Words = {
  /** In a menu, a header or a foot, which are often painted apart. */
  inFrame: boolean;
  ink: string;
  length: number;
  /** What's painted under them. Null over a picture. */
  page: string | null;
  size: number;
  style: CSSStyleDeclaration;
  top: number;
};

export function isShown(element: Element): boolean {
  const box = element.getBoundingClientRect();
  const { opacity, visibility } = getComputedStyle(element);

  return (
    box.width > SMALLEST_BOX &&
    box.height > SMALLEST_BOX &&
    box.right > 0 &&
    box.left < innerWidth &&
    box.top + scrollY < DEEPEST &&
    visibility !== "hidden" &&
    Number(opacity) > BARELY_SEEN
  );
}

function ancestorsOf(element: Element | null): Element[] {
  const found: Element[] = [];

  for (let at = element; at; at = at.parentElement) {
    found.push(at);
  }

  return found;
}

/** The color behind an element. Null when that's a picture or a gradient. */
export function pageUnder(element: Element | null, paint: Paint): string | null {
  for (const at of ancestorsOf(element)) {
    const { backgroundColor, backgroundImage } = getComputedStyle(at);
    const { alpha, hex } = paint(backgroundColor);

    if (alpha > SOLID) {
      return hex;
    }

    if (/url\(|gradient/u.test(backgroundImage)) {
      return null;
    }
  }

  return "#ffffff";
}

function floats(element: Element): boolean {
  return ancestorsOf(element).some((at) => getComputedStyle(at).position === "fixed");
}

export function readWords(paint: Paint): Words[] {
  const found: Words[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.replaceAll(/\s+/gu, " ").trim() ?? "";
    const element = node.parentElement;

    if (
      element &&
      text.length >= SHORTEST_WORD &&
      !element.closest(`${OVERLAYS},${UNREAD}`) &&
      isShown(element) &&
      !floats(element)
    ) {
      const style = getComputedStyle(element);
      const { alpha, hex } = paint(style.color);

      if (alpha > HALF_SEEN) {
        found.push({
          inFrame: element.closest(FRAME) !== null,
          ink: hex,
          length: text.length,
          page: pageUnder(element, paint),
          size: cssNumber(style.fontSize),
          style,
          top: element.getBoundingClientRect().top,
        });
      }
    }
  }

  return found;
}
