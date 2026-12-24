import "server-only";
import { revalidateTag } from "next/cache";

/** Nothing is kept under it. */
const PRESS_TAG = "dashboard-press";

/**
 * Draws the page again in the action's answer, and drops every page the browser holds, since they
 * show the same records. Next.js's own `refresh()` keeps what the browser prefetched, which is most
 * of a dashboard page (`use cache: private`), even when the write expired its tag first: the press
 * then looks as if it did nothing.
 */
export function showChange(): void {
  revalidateTag(PRESS_TAG, { expire: 0 });
}
