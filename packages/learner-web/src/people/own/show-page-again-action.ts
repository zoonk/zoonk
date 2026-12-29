"use server";

import { revalidateTag } from "next/cache";

/** Nothing is kept under it. */
const WRITE_TAG = "own-page-write";

/**
 * After a write the API made: draws the page again in this answer and drops what the browser holds
 * of it. The router's own `refresh()` keeps private reads it prefetched, so a new photo wouldn't show.
 */
export async function showPageAgainAction(): Promise<void> {
  revalidateTag(WRITE_TAG, { expire: 0 });
}
