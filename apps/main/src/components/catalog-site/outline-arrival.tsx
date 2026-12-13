"use client";

import { useLayoutEffect } from "react";
import { UNFOLD_EVENT } from "./outline-more";

function findLinkedChapter(): HTMLDetailsElement | null {
  const id = decodeURIComponent(globalThis.location.hash.slice(1));
  const target = id ? document.querySelector(`#${CSS.escape(id)}`) : null;
  return target instanceof HTMLDetailsElement ? target : null;
}

/**
 * A link to a chapter (a chapter page's "All lessons") arrives at it opened: its group unfolds and
 * its lessons show, which the browser's own jump can't do for a folded or closed chapter. Rendered
 * after the outline, so the groups listen before it looks.
 */
export function OutlineArrival() {
  // Before the router scrolls to the address's target after a tap, so the chapter is there to reach.
  useLayoutEffect(() => {
    const arrive = () => {
      const chapter = findLinkedChapter();

      if (!chapter) {
        return;
      }

      chapter.closest("[hidden]")?.dispatchEvent(new Event(UNFOLD_EVENT));
      chapter.open = true;
      chapter.scrollIntoView({ block: "start" });
    };

    arrive();
    globalThis.addEventListener("hashchange", arrive);
    return () => globalThis.removeEventListener("hashchange", arrive);
  }, []);

  return null;
}
