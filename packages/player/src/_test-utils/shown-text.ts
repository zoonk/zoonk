import { type Locator, page } from "vitest/browser";

/** The words as the screen draws them, past the copy a screen reader takes from a screen that just arrived. */
export function shownText(...query: Parameters<typeof page.getByText>): Locator {
  return page.getByText(...query).last();
}
