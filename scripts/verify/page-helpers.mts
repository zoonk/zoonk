/* oxlint-disable max-lines-per-function, unicorn/consistent-function-scoping -- The installer is serialized into each measured page, so its helpers live inside it. */
/** What an element draws, in viewport pixels. */
type InkBox = { bottom: number; left: number; right: number; top: number };

declare global {
  var zoonkPage: {
    /**
     * What it draws: its text by its line boxes, a Lucide glyph by its drawn shape, a picture by
     * its frame, and the boxes it or its children paint. Null when it draws nothing.
     * An optional predicate excludes subtrees from the measurement.
     */
    ink: (element: Element, include?: (element: Element) => boolean) => InkBox | null;
    label: (element: Element, visibleOnly?: boolean) => string;
    /** It draws a box: a fill that differs from what's behind it, a border on these sides, or a ring. */
    paints: (element: Element, sides?: readonly ("bottom" | "left" | "right" | "top")[]) => boolean;
    pixels: (value: string) => number;
    /** A box in page coordinates, rounded, so it matches the full-page screenshot. */
    pageBox: (rect: InkBox) => InkBox;
    place: (element: HTMLElement) => { height: number; left: number; top: number; width: number };
    rgba: (color: string) => [number, number, number, number];
    /** Its rings (`ring-*`), as their spread outside it; 0 for an inset one. */
    rings: (element: Element) => number[];
    /** To a tenth of a pixel. */
    round: (value: number) => number;
    /** Where the pinned bar that holds `over` covers `element`, when the page scrolls it out from under. */
    passingBar: (element: Element, over: Element) => DOMRect | null;
    shownInLayout: (element: HTMLElement) => boolean;
    shown: (element: Element) => boolean;
    union: (rects: InkBox[]) => InkBox | null;
  };
}

export function installPageHelpers() {
  const CLIPS = new Set(["auto", "clip", "hidden", "scroll"]);

  function shownInLayout(element: HTMLElement) {
    return (
      element.isConnected &&
      element.offsetWidth > 0 &&
      element.offsetHeight > 0 &&
      getComputedStyle(element).clipPath !== "inset(50%)" &&
      element.checkVisibility({ visibilityProperty: true })
    );
  }

  function shown(element: Element) {
    const box = element.getBoundingClientRect();

    return (
      box.width > 1 &&
      box.height > 1 &&
      getComputedStyle(element).clipPath !== "inset(50%)" &&
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    );
  }

  function passingBar(element: Element, over: Element) {
    function isPinned(box: Element) {
      const style = getComputedStyle(box);
      const sticks = style.top !== "auto" || style.bottom !== "auto";

      return style.position === "fixed" || (style.position === "sticky" && sticks);
    }

    function closest(from: Element, matches: (box: Element) => boolean): Element | null {
      return matches(from) ? from : from.parentElement && closest(from.parentElement, matches);
    }

    /** What's in a pinned box, or one that scrolls by itself, stays put as the page scrolls. */
    function holdsStill(box: Element) {
      const scrolls =
        box !== document.body &&
        box !== document.documentElement &&
        box.scrollHeight > box.clientHeight &&
        ["auto", "scroll"].includes(getComputedStyle(box).overflowY);

      return scrolls || isPinned(box);
    }

    const edge = closest(over, isPinned)?.getBoundingClientRect();
    const { bottom, top } = element.getBoundingClientRect();

    if (!edge || bottom <= edge.top || top >= edge.bottom || closest(element, holdsStill)) {
      return null;
    }

    const left = document.documentElement.scrollHeight - innerHeight - scrollY;

    const clears =
      edge.top + edge.bottom < innerHeight
        ? edge.bottom - top <= scrollY
        : bottom - edge.top <= left;

    return clears ? edge : null;
  }

  function label(element: Element, visibleOnly = false) {
    const id = element.getAttribute("aria-labelledby")?.split(" ")[0];
    const labelledBy = id ? document.querySelector(`#${CSS.escape(id)}`) : null;
    const source = visibleOnly ? element : (labelledBy ?? element);
    // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- The label leaves hidden words out.
    const text = source instanceof HTMLElement ? source.innerText : source.textContent;

    return (
      ((visibleOnly ? text : (element.getAttribute("aria-label") ?? text)) ?? "")
        .replaceAll(/\s+/gu, " ")
        .trim() ||
      element.getAttribute("placeholder") ||
      ""
    );
  }

  function place(element: HTMLElement) {
    let left = 0;
    let top = 0;

    for (
      let current: HTMLElement | null = element;
      current;
      current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null
    ) {
      left += current.offsetLeft;
      top += current.offsetTop;
    }

    return { height: element.offsetHeight, left, top, width: element.offsetWidth };
  }

  function pixels(value: string) {
    return Number(value.replace(/px$/u, "")) || 0;
  }

  const TENTH = 10;

  function round(value: number) {
    return Math.round(value * TENTH) / TENTH;
  }

  function pageBox(rect: InkBox): InkBox {
    return {
      bottom: round(rect.bottom + scrollY),
      left: round(rect.left + scrollX),
      right: round(rect.right + scrollX),
      top: round(rect.top + scrollY),
    };
  }

  const MIN_FILL_DIFFERENCE = 6;
  const OPAQUE = 255;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const paint = canvas.getContext("2d", { willReadFrequently: true });

  /** Any CSS color (`oklch`, `lab`, …) as the RGBA the screen draws, through a canvas. */
  function rgba(color: string): [number, number, number, number] {
    if (!paint) {
      return [0, 0, 0, 0];
    }

    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = color;
    paint.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0, alpha = 0] = paint.getImageData(0, 0, 1, 1).data;
    return [red, green, blue, alpha];
  }

  function behind(element: Element) {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const color = rgba(getComputedStyle(parent).backgroundColor);

      if (color[3] > 0) {
        return color;
      }
    }

    return rgba(getComputedStyle(document.body).backgroundColor);
  }

  function filled(element: Element) {
    const fill = rgba(getComputedStyle(element).backgroundColor);
    const under = behind(element);
    const alpha = fill[3] / OPAQUE;

    const difference = under
      .slice(0, 3)
      .reduce(
        (total, channel, index) => total + Math.abs(((fill[index] ?? 0) - channel) * alpha),
        0,
      );

    return alpha > 0 && difference > MIN_FILL_DIFFERENCE;
  }

  /** The rings it draws (`ring-*`: a box shadow with no offset or blur), as their spread outside it. */
  function rings(element: Element) {
    return getComputedStyle(element)
      .boxShadow.split(/,(?![^(]*\))/u)
      .flatMap((shadow) => {
        const color = /^(?:[a-z]+\([^)]*\)|#\w+|[a-z]+)/iu.exec(shadow.trim())?.[0] ?? "";
        const rest = shadow.trim().slice(color.length).trim();
        const [x, y, blur, spread = 0] = rest.split(/\s+/u).map((part) => pixels(part));
        const ring = x === 0 && y === 0 && blur === 0 && spread > 0 && rgba(color)[3] > 0;

        if (!ring) {
          return [];
        }

        return [rest.endsWith("inset") ? 0 : spread];
      });
  }

  function paints(
    element: Element,
    sides: readonly ("bottom" | "left" | "right" | "top")[] = ["left", "right"],
  ) {
    const style = getComputedStyle(element);

    return (
      filled(element) ||
      rings(element).length > 0 ||
      sides.every(
        (side) =>
          pixels(style.getPropertyValue(`border-${side}-width`)) > 0 &&
          rgba(style.getPropertyValue(`border-${side}-color`))[3] > 0,
      )
    );
  }

  const HALF = 0.5;

  function union(rects: InkBox[]): InkBox | null {
    if (rects.length === 0) {
      return null;
    }

    return {
      bottom: Math.max(...rects.map((rect) => rect.bottom)),
      left: Math.min(...rects.map((rect) => rect.left)),
      right: Math.max(...rects.map((rect) => rect.right)),
      top: Math.min(...rects.map((rect) => rect.top)),
    };
  }

  function rectsOf(select: (range: Range) => void): DOMRect[] {
    const range = document.createRange();
    select(range);
    return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
  }

  /** Preserved spaces hang past the line's end (https://www.w3.org/TR/css-text-3/#hang), and draw nothing. */
  function textRects(node: Node): DOMRect[] {
    const preserves =
      node.parentElement && getComputedStyle(node.parentElement).whiteSpace === "pre-wrap";

    if (!preserves) {
      return rectsOf((range) => range.selectNodeContents(node));
    }

    return [...(node.textContent ?? "").matchAll(/\S+/gu)].flatMap(({ 0: word, index }) =>
      rectsOf((range) => {
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
      }),
    );
  }

  /** A Lucide glyph by its drawn shape (stroke included); any other picture by its frame. */
  function glyphRect(svg: SVGSVGElement): InkBox | null {
    const matrix = svg.getScreenCTM();
    const shape = svg.getBBox();

    if (!matrix || shape.width === 0 || shape.height === 0) {
      return null;
    }

    if (!svg.classList.contains("lucide")) {
      return svg.getBoundingClientRect();
    }

    const style = getComputedStyle(svg);

    const half = style.stroke === "none" ? 0 : pixels(style.strokeWidth) * HALF;

    const corners = [
      new DOMPoint(shape.x - half, shape.y - half),
      new DOMPoint(shape.x + shape.width + half, shape.y + shape.height + half),
    ].map((point) => point.matrixTransform(matrix));

    return union(
      corners.map((point) => ({ bottom: point.y, left: point.x, right: point.x, top: point.y })),
    );
  }

  /** What an element draws: its text, its glyphs and pictures, and the boxes it or its children paint. */
  function ink(element: Element, include?: (element: Element) => boolean): InkBox | null {
    if (include && !include(element)) {
      return null;
    }

    const style = getComputedStyle(element);
    // A `display: contents` wrapper has no box of its own; what it holds still draws.
    const contents = style.display === "contents";
    const boxed = !contents && shown(element);

    // An element with no size still draws what overflows it, unless it clips it, is visually
    // hidden, or isn't rendered (a closed `details`).
    if (
      !contents &&
      !boxed &&
      (style.clipPath === "inset(50%)" ||
        CLIPS.has(style.overflowX) ||
        CLIPS.has(style.overflowY) ||
        !element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
    ) {
      return null;
    }

    if (element instanceof SVGSVGElement) {
      return glyphRect(element);
    }

    if (element.matches("img, video, canvas, input, textarea, select")) {
      return element.getBoundingClientRect();
    }

    const own =
      boxed && paints(element, ["top", "right", "bottom", "left"])
        ? [element.getBoundingClientRect()]
        : [];

    const texts = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
      .flatMap((node) => textRects(node));

    const children = [...element.children].flatMap((child) => {
      const drawn = ink(child, include);
      return drawn ? [drawn] : [];
    });

    return clipped(element, style, union([...own, ...texts, ...children]));
  }

  /**
   * What an element's own overflow clip leaves shown of what it draws, such as a line of facts that
   * hangs its wrapped line's dot past its edge to hide it.
   */
  function clipped(element: Element, style: CSSStyleDeclaration, drawn: InkBox | null) {
    const across = CLIPS.has(style.overflowX);
    const down = CLIPS.has(style.overflowY);

    if (!drawn || (!across && !down)) {
      return drawn;
    }

    const box = element.getBoundingClientRect();

    return {
      bottom: down ? Math.min(drawn.bottom, box.bottom) : drawn.bottom,
      left: across ? Math.max(drawn.left, box.left) : drawn.left,
      right: across ? Math.min(drawn.right, box.right) : drawn.right,
      top: down ? Math.max(drawn.top, box.top) : drawn.top,
    };
  }

  globalThis.zoonkPage = {
    ink,
    label,
    pageBox,
    paints,
    passingBar,
    pixels,
    place,
    rgba,
    rings,
    round,
    shown,
    shownInLayout,
    union,
  };
}
