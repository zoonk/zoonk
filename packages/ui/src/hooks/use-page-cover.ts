"use client";

import { type RefObject, useLayoutEffect } from "react";

/**
 * Tells the page how much of its edge a pinned piece covers, so the browser stops what it scrolls
 * into sight clear of it: the line being typed, what Tab reaches. `over` finds what the piece draws
 * past its own box, and what the piece sits in gets that height as `--page-cover-over`, to keep it
 * clear of the page's last rows. Each property is registered in `globals.css`, where the page's
 * scroll padding reads it.
 */
export function usePageCover({
  over,
  property,
  ref,
}: {
  over?: string;
  property: "--bottom-bar-cover" | "--task-header-cover";
  ref: RefObject<HTMLElement | null>;
}) {
  useLayoutEffect(() => {
    const pinned = ref.current;

    if (!pinned) {
      return;
    }

    const page = document.documentElement;
    const extra = over ? pinned.querySelector<HTMLElement>(over) : null;
    const frame = over ? pinned.parentElement : null;

    const measure = () => {
      const beyond = extra?.offsetHeight ?? 0;
      page.style.setProperty(property, `${pinned.offsetHeight + beyond}px`);
      frame?.style.setProperty("--page-cover-over", `${beyond}px`);
    };

    const observer = new ResizeObserver(measure);
    observer.observe(pinned);

    if (extra) {
      observer.observe(extra);
    }

    return () => {
      observer.disconnect();
      page.style.removeProperty(property);
      frame?.style.removeProperty("--page-cover-over");
    };
  }, [over, property, ref]);
}
