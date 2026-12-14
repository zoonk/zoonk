export function canScrollAlong(element: Element, axis: "x" | "y"): boolean {
  const { overflowX, overflowY } = getComputedStyle(element);
  const overflow = axis === "x" ? overflowX : overflowY;

  const hidden =
    axis === "x"
      ? element.scrollWidth - element.clientWidth
      : element.scrollHeight - element.clientHeight;

  return (overflow === "auto" || overflow === "scroll") && hidden > 0;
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
