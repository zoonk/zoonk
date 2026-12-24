"use client";

import { ReadingCompany } from "@zoonk/ui/patterns/company-page/reading-company";
import { useExtracted } from "next-intl";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * The website someone just typed being read, over this page from the press until its own address
 * answers. That site draws the same wait, so the browser goes from one to the other with nothing
 * moving.
 */
export function ReadingWebsite({
  returnFocus,
  website,
}: {
  /** What takes the focus again when the website couldn't be read. */
  returnFocus: RefObject<HTMLElement | null>;
  website: string;
}) {
  const t = useExtracted("websiteBox");

  const title = t({
    description:
      "Title while we read the website of a company that just typed its address, before we show who we think it is.",
    message: "Reading your website",
  });

  const dialog = useRef<HTMLDialogElement>(null);

  // A layout effect, so it's closed while still in the page: until then nothing under it takes focus.
  useLayoutEffect(() => {
    const opened = dialog.current;
    const field = returnFocus.current;
    opened?.showModal();

    return () => {
      opened?.close();
      field?.focus();
    };
  }, [returnFocus]);

  return createPortal(
    <dialog
      aria-label={title}
      className="duration-base m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain transition-opacity starting:opacity-0"
      // Esc would leave the website being read with nothing on screen saying so.
      onCancel={(event) => event.preventDefault()}
      ref={dialog}
    >
      <ReadingCompany title={title} website={website} />
    </dialog>,
    document.body,
  );
}
