import { type Metadata } from "next";

/**
 * A page rendered on request has started its answer before it learns its address moved, so the
 * move reaches the browser as a script. A crawler that doesn't run scripts never follows it, and
 * this tells it to leave the page out.
 */
export const MOVED_PAGE_METADATA: Metadata = { robots: { follow: true, index: false } };
