/* oxlint-disable max-lines-per-function, max-statements, unicorn/consistent-function-scoping -- `readLines` is sent to the page as one function, so its helpers live inside it (`probe.mts`). */

/** A horizontal rule: one drawn side of an element that isn't a box, or a thin filled bar (`Separator`, `<hr>`). */
export type Rule = { label: string; left: number; right: number; top: number };

/** A shape outlined on all four sides, by its border or a ring: a field, a button, a panel. */
export type OutlinedBox = {
  bottom: number;
  control: boolean;
  label: string;
  left: number;
  right: number;
  top: number;
};

/** Something a person reads, sees or presses: what a line could be separating. */
export type Content = { bottom: number; left: number; right: number; top: number };

export type LinePage = { boxes: OutlinedBox[]; content: Content[]; rules: Rule[] };

/**
 * Runs in the browser, so it reads nothing outside itself. Positions are relative to the page and
 * rounded to a tenth of a pixel. A bar pinned to the frame (`fixed`, `sticky`) is left out: its
 * edge is where the page scrolls under it, a line's clearest job.
 */
export function readLines(): LinePage {
  const LABEL_LENGTH = 32;
  const SHORTEST_RULE = 24;
  const THIN = 2;
  /** A box this short around a field is the field's own outline (a composer, a search row). */
  const ONE_ROW = 64;
  const ALL_SIDES = 4;
  const TENTH = 10;
  const { label, pixels, rgba, rings, shown } = globalThis.zoonkPage;
  const { scrollX, scrollY } = globalThis;
  const pinnedCache = new Map<Element, boolean>();

  const CONTROL =
    "input, textarea, select, button, label, a[href], [role=button], [role=textbox], [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=tab], [contenteditable=true]";

  function round(value: number) {
    return Math.round(value * TENTH) / TENTH;
  }

  function place(rect: DOMRect): Content {
    return {
      bottom: round(rect.bottom + scrollY),
      left: round(rect.left + scrollX),
      right: round(rect.right + scrollX),
      top: round(rect.top + scrollY),
    };
  }

  function pinned(element: Element | null): boolean {
    if (!element || element === document.body) {
      return false;
    }

    const known = pinnedCache.get(element);

    if (known !== undefined) {
      return known;
    }

    const { position } = getComputedStyle(element);
    const result = position === "fixed" || position === "sticky" || pinned(element.parentElement);
    pinnedCache.set(element, result);
    return result;
  }

  function drawnSide(style: CSSStyleDeclaration, side: string) {
    return (
      pixels(style.getPropertyValue(`border-${side}-width`)) > 0 &&
      !["hidden", "none"].includes(style.getPropertyValue(`border-${side}-style`)) &&
      rgba(style.getPropertyValue(`border-${side}-color`))[3] > 0
    );
  }

  /** A field by the first line of its label, anything else by the words it shows. */
  function named(element: Element) {
    const field =
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement;

    const holder = field ? element.labels?.[0] : undefined;
    const walker = holder ? document.createTreeWalker(holder, NodeFilter.SHOW_TEXT) : null;
    let first = walker?.nextNode();

    while (first && !first.textContent?.trim()) {
      first = walker?.nextNode();
    }

    const words = first?.textContent?.trim() || label(element, !field);
    const text = words.replaceAll(/\s+/gu, " ").slice(0, LABEL_LENGTH);
    return text ? `"${text}"` : element.tagName.toLowerCase();
  }

  function isControl(element: Element, height: number) {
    return (
      element.matches(CONTROL) ||
      (height <= ONE_ROW && element.querySelector("input, textarea, select") !== null)
    );
  }

  function rulesOf(element: Element, style: CSSStyleDeclaration, at: Content): Rule[] {
    const thinBar =
      at.bottom - at.top <= THIN &&
      rgba(style.backgroundColor)[3] > 0 &&
      element.children.length === 0;

    const top = drawnSide(style, "top") || thinBar ? [at.top] : [];

    const bottom = drawnSide(style, "bottom")
      ? [round(at.bottom - pixels(style.borderBottomWidth))]
      : [];

    return [...top, ...bottom].map((y) => ({
      label: named(element),
      left: at.left,
      right: at.right,
      top: y,
    }));
  }

  const rules: Rule[] = [];
  const boxes: OutlinedBox[] = [];
  const content: Content[] = [];
  const elements = [...document.body.querySelectorAll("*")];

  for (const element of elements.filter((item) => shown(item) && !pinned(item))) {
    const style = getComputedStyle(element);
    const at = place(element.getBoundingClientRect());
    const control = isControl(element, at.bottom - at.top);
    const sides = ["top", "right", "bottom", "left"].filter((side) => drawnSide(style, side));

    if (sides.length === ALL_SIDES || rings(element).length > 0) {
      boxes.push({ ...at, control, label: named(element) });
    } else if (at.right - at.left >= SHORTEST_RULE) {
      rules.push(...rulesOf(element, style, at));
    }

    // A label wraps its field; its words are counted below, by their own line boxes.
    const pressable = control && !(element instanceof HTMLLabelElement);

    if (pressable || element.matches("img, svg, canvas, video")) {
      content.push(at);
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texts: Node[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    texts.push(node);
  }

  for (const node of texts) {
    const parent = node.parentElement;

    if (node.textContent?.trim() && parent && shown(parent) && !pinned(parent)) {
      const range = document.createRange();
      range.selectNodeContents(node);

      content.push(
        ...[...range.getClientRects()]
          .filter((rect) => rect.width > 0 && rect.height > 0)
          .map((rect) => place(rect)),
      );
    }
  }

  return { boxes, content, rules };
}
