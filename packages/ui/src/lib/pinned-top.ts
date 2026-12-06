/**
 * Marks what a frame pins over the top of its page (a task's header, a page's top bar), so what
 * grows from the bottom (the bottom bar's band) stops under it.
 */
export const PINNED_TOP_PROPS = { "data-pinned-top": "" } as const;

/** The top a frame pins over the page that holds `element`: the nearest frame's own. */
export function findPinnedTop(element: Element): Element | null {
  return element.closest(":has([data-pinned-top])")?.querySelector("[data-pinned-top]") ?? null;
}
