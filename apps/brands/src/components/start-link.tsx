"use client";

import { type ReactNode } from "react";

/** Leads to the website box with `id`, ready to type in. Without scripts it scrolls there. */
export function StartLink({ children, id }: { children: ReactNode; id: string }) {
  return (
    <a
      className="st-button"
      href={`#${id}`}
      // oxlint-disable-next-line zoonk/held-press-control -- Before the page hydrates the link itself leads to the box.
      onClick={(event) => {
        const field = document.querySelector<HTMLInputElement>(`#${id}`);

        if (field) {
          event.preventDefault();
          field.focus({ preventScroll: true });
          field.scrollIntoView({ block: "center" });
        }
      }}
    >
      {children}
    </a>
  );
}
