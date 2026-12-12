"use client";

import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/** The browser's event for revealing hidden content to reach what's sought; the outline's arrival sends it too. */
export const UNFOLD_EVENT = "beforematch";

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
      <div className="st-omore" hidden={!open} ref={folded}>
        {children}
      </div>
      {!open && (
        <button className="st-omore-go" onClick={() => setOpen(true)} type="button">
          {label}
          <ChevronDownIcon aria-hidden="true" />
        </button>
      )}
    </>
  );
}
