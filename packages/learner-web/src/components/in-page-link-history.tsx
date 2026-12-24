"use client";

import { useEffect } from "react";

/**
 * Next.js ignores Back to an entry it didn't write, and a plain link to a part of the page
 * (`href="#companies"`) writes one: the address went back while the page stayed. Replacing the entry
 * gives it the router's own state, and the browser still scrolls there and moves the keyboard with it.
 */
function claimEntry() {
  if (globalThis.history.state === null) {
    globalThis.history.replaceState(null, "", globalThis.location.href);
  }
}

export function InPageLinkHistory() {
  useEffect(() => {
    globalThis.addEventListener("hashchange", claimEntry);
    return () => globalThis.removeEventListener("hashchange", claimEntry);
  }, []);

  return null;
}
