import { type DefaultTreeAdapterMap, defaultTreeAdapter, parse } from "parse5";

/** `<b>`. */
const SHORTEST_TAG = 3;
/** What a browser adds to any page, and opens again after a tag someone forgot to close. */
const MOST_ADDED = 10_000;
/** Twice a directory of a hundred thousand links. */
const MOST_ELEMENTS = 500_000;

/**
 * A page as a browser builds it. HTML opens every tag left open again in each paragraph after it, so
 * a small file can ask for millions of elements: one with more than it has room to write is refused.
 */
export function parsePage(html: string): DefaultTreeAdapterMap["document"] {
  const most = Math.min(MOST_ELEMENTS, html.length / SHORTEST_TAG + MOST_ADDED);
  let count = 0;

  return parse<DefaultTreeAdapterMap>(html, {
    treeAdapter: {
      ...defaultTreeAdapter,
      createElement: (...element) => {
        count += 1;

        if (count > most) {
          throw new Error("A page has more elements than it says");
        }

        return defaultTreeAdapter.createElement(...element);
      },
    },
  });
}
