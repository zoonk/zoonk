"use client";

import { XIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

/** Two lines, not three: the design's menu mark. */
function MenuMark() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
    >
      <path d="M4 9h16" />
      <path d="M4 15h16" />
    </svg>
  );
}

/**
 * The phone's menu: a full sheet over the page, a modal dialog so focus stays in it and returns to
 * the button on close. A tap on one of its links closes it as the link opens its page.
 */
export function SiteSheet({
  children,
  closeLabel,
  label,
  logo,
}: {
  children: ReactNode;
  closeLabel: string;
  label: string;
  logo: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;

    const closeOnLink = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a")) {
        dialog?.close();
      }
    };

    dialog?.addEventListener("click", closeOnLink);
    return () => dialog?.removeEventListener("click", closeOnLink);
  }, []);

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={label}
        className="st-menu-button"
        onClick={() => {
          ref.current?.showModal();
          closeRef.current?.focus();
        }}
        type="button"
      >
        <MenuMark />
      </button>

      <dialog aria-label={label} className="st-sheet" ref={ref}>
        <div className="st-sheet-top st-wrap">
          {logo}
          <button
            aria-label={closeLabel}
            className="st-menu-button"
            onClick={() => ref.current?.close()}
            ref={closeRef}
            type="button"
          >
            <XIcon aria-hidden="true" />
          </button>
        </div>
        {children}
      </dialog>
    </>
  );
}
