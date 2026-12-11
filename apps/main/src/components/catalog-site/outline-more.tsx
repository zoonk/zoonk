"use client";

import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

/**
 * A very long group's first chapters, with the rest folded behind one button. The folded chapters
 * stay in the page's HTML, so search engines read every one.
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

  return (
    <>
      {first}
      <div className="st-omore" hidden={!open}>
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
