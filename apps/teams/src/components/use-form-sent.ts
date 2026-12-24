"use client";

import { type RefObject, useEffect, useState } from "react";

/** Whether the plain form around a button was sent and the browser still waits for the next page. */
export function useFormSent(button: RefObject<HTMLButtonElement | null>): boolean {
  const [isSent, setIsSent] = useState(false);

  useEffect(() => {
    const form = button.current?.form;
    const onSubmit = () => setIsSent(true);
    // Coming back with the browser's own button shows the page as it was left.
    const onShow = () => setIsSent(false);

    form?.addEventListener("submit", onSubmit);
    globalThis.addEventListener("pageshow", onShow);

    return () => {
      form?.removeEventListener("submit", onSubmit);
      globalThis.removeEventListener("pageshow", onShow);
    };
  }, [button]);

  return isSent;
}
