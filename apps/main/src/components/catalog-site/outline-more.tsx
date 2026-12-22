"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/** The browser's event for revealing hidden content to reach what's sought; the outline's arrival sends it too. */
const UNFOLD_EVENT = "beforematch";

/** Shows a chapter's lessons, unfolding the group it's in. */
export function openChapter(chapter: Element) {
  chapter.closest("[hidden]")?.dispatchEvent(new Event(UNFOLD_EVENT));

  const lessons = chapter.querySelector("details");

  if (lessons) {
    lessons.open = true;
  }
}

/**
 * A very long group's first chapters, with the rest folded behind one button. The folded chapters
 * stay in the page's HTML, so search engines read every one, and a link to one unfolds them.
 */
export function OutlineMore({
  children,
  first,
  label,
}: {
  children: ReactNode;
  first: ReactNode;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const folded = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = folded.current;

    // Shown at once, before the router scrolls to the link's target; the state follows.
    const unfold = () => {
      if (element) {
        element.hidden = false;
      }

      setOpen(true);
    };

    element?.addEventListener(UNFOLD_EVENT, unfold);
    return () => element?.removeEventListener(UNFOLD_EVENT, unfold);
  }, []);

  return (
    <>
      {first}
      <div hidden={!open} ref={folded}>
        {children}
      </div>
      {!open && (
        <button
          className="st-button st-button-ghost st-outline-more"
          onClick={() => setOpen(true)}
          type="button"
        >
          {label}
        </button>
      )}
    </>
  );
}
