export function canScrollAlong(element: Element, axis: "x" | "y"): boolean {
  const { overflowX, overflowY } = getComputedStyle(element);
  const overflow = axis === "x" ? overflowX : overflowY;

  const hidden =
    axis === "x"
      ? element.scrollWidth - element.clientWidth
      : element.scrollHeight - element.clientHeight;

  return (overflow === "auto" || overflow === "scroll") && hidden > 0;
}

/**
 * Brings what the keyboard focused whole into a sideways scroller, clear of its scroll padding: a
 * browser leaves it cut while about 32px of it shows. A press moves nothing, since that would lose
 * its click or, in a text field (`:focus-visible` on a press too), the words being selected.
 */
export function revealFocused({ currentTarget, target }: React.FocusEvent) {
  if (target !== currentTarget && target.matches(":focus-visible:not(textarea)")) {
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

/** The box can resize, its content can change size or be replaced, and its controls can stop taking focus. */
export function observeScrollBox({ box, check }: { box: HTMLElement; check: () => void }) {
  const resized = new ResizeObserver(check);

  const watch = () => {
    resized.disconnect();
    resized.observe(box);

    for (const child of box.children) {
      resized.observe(child);
    }

    check();
  };

  watch();

  const changed = new MutationObserver(watch);

  changed.observe(box, {
    attributeFilter: ["disabled", "href", "tabindex"],
    characterData: true,
    childList: true,
    subtree: true,
  });

  return () => {
    resized.disconnect();
    changed.disconnect();
  };
}
