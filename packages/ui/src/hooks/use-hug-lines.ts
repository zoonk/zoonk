"use client";

import { useLayoutEffect, useRef } from "react";

/** How wide the box's shown text runs, from its leftmost glyph to its rightmost, across every line. */
function textWidth(box: HTMLElement): number {
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;

    // Text only a screen reader gets sits in a 1px box and takes no room on the screen.
    if (parent && parent.getBoundingClientRect().width > 1) {
      range.selectNodeContents(node);

      for (const rect of range.getClientRects()) {
        if (rect.width > 0) {
          left = Math.min(left, rect.left);
          right = Math.max(right, rect.right);
        }
      }
    }
  }

  return right > left ? right - left : 0;
}

function edges(box: HTMLElement): number {
  const style = getComputedStyle(box);

  return [
    style.borderLeftWidth,
    style.borderRightWidth,
    style.paddingLeft,
    style.paddingRight,
  ].reduce((sum, value) => sum + (Number(value.replace("px", "")) || 0), 0);
}

/**
 * A box as wide as its longest line. CSS keeps a box whose text wraps as wide as the room it
 * wrapped in, so a wrapped line leaves the box's end empty; this narrows the box once it is laid
 * out, and again when its room changes. The room is watched two levels up, since a parent that
 * fits its content only changes when the box does.
 */
export function useHugLines<TElement extends HTMLElement>() {
  const ref = useRef<TElement>(null);

  useLayoutEffect(() => {
    const box = ref.current;
    const room = box?.parentElement;

    if (!box || !room) {
      return;
    }

    const hug = () => {
      box.style.width = "";
      const text = textWidth(box);

      if (text === 0) {
        return;
      }

      const width = Math.ceil(text + edges(box));

      if (width < box.getBoundingClientRect().width) {
        box.style.width = `${width}px`;
      }
    };

    hug();

    const observer = new ResizeObserver(hug);
    observer.observe(room);

    if (room.parentElement) {
      observer.observe(room.parentElement);
    }

    document.fonts.addEventListener("loadingdone", hug);

    return () => {
      document.fonts.removeEventListener("loadingdone", hug);
      observer.disconnect();
    };
  });

  return ref;
}
