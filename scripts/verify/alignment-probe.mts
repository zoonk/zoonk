import {
  type Bounds,
  type Capture,
  type CaptureElement,
  LOCALE_PREFIX,
  PAGE_RULES,
} from "./alignment-capture.mts";
/* oxlint-disable max-lines, max-lines-per-function, max-statements, complexity, unicorn/consistent-function-scoping -- `readAlignment` is sent to the page as one function, so its helpers live inside it (`probe.mts`). */
import { type Part, type WebPiece } from "./alignment-table.mts";
import { type Scheme, VIEWPORTS, type ViewportName } from "./viewports.mts";
import { pageKind } from "./words.mts";

export type AlignmentPage = Pick<Capture, "activeSurface" | "elements" | "publicPage">;

/**
 * Runs in the browser, so it reads nothing outside itself and its arguments. Positions are page
 * pixels as measured, so a full-page screenshot shows them.
 */
export function readAlignment({
  actions: controls,
  anchors = [],
  columns,
  pieces,
  pinned: pinnedBars,
  surfaces,
}: {
  actions: string;
  /** A scenario's anchors: the first showing match of each is written for its state pair. */
  anchors?: { id: string; web: string }[];
  columns: string;
  pieces: { name: string; web: WebPiece }[];
  /** Bars pinned to the screen's bottom, which nothing rests under at the scroll's end. */
  pinned: string;
  surfaces: string;
}): AlignmentPage {
  const LABEL_LENGTH = 32;
  const FOLD_PANEL = "[data-slot=collapsible-content]";
  // oxlint-disable-next-line no-magic-numbers -- Sample the middle and both sides of the overlap.
  const PINNED_SAMPLE_X = [0.1, 0.5, 0.9];
  const { shown } = globalThis.zoonkPage;
  const { scrollX, scrollY } = globalThis;
  const pinnedRows = new Map<string, Element>();

  const bounds = (rect: { bottom: number; left: number; right: number; top: number }): Bounds => [
    rect.left + scrollX,
    rect.top + scrollY,
    rect.right - rect.left,
    rect.bottom - rect.top,
  ];

  type Rect = { bottom: number; left: number; right: number; top: number };

  function union(rects: Rect[]): Rect | null {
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

  function name(element: Element): string {
    const text = globalThis.zoonkPage.label(element, true).slice(0, LABEL_LENGTH);

    if (text) {
      return `"${text}"`;
    }

    const slot = element instanceof HTMLElement ? element.dataset.slot : undefined;
    return `<${element.tagName.toLowerCase()}${slot ? ` ${slot}` : ""}>`;
  }

  const inkOf = globalThis.zoonkPage.ink;

  /** Room held by something that draws nothing, hidden things included (opacity 0, `invisible`). */
  function holdsRoom(element: Element) {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);

    // Out of the flow (a spinner laid over a glyph, words only for screen readers), it holds no room.
    // An empty slot can hold room one way only: 20 px wide and no height in a row.
    if (
      (box.width < 1 && box.height < 1) ||
      style.display === "contents" ||
      ["absolute", "fixed"].includes(style.position)
    ) {
      return false;
    }

    // Not rendered at all (a closed `<details>`'s answer) holds no room, though it keeps a size.
    if (!element.checkVisibility()) {
      return false;
    }

    const visible = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    return !visible || inkOf(element) === null;
  }

  /** The outermost elements inside `root` that hold room and draw nothing. */
  function holders(root: Element): Element[] {
    return [...root.children].flatMap((child) => {
      if (holdsRoom(child)) {
        return [child];
      }

      const outOfFlow = ["absolute", "fixed"].includes(getComputedStyle(child).position);
      return child instanceof SVGElement || outOfFlow ? [] : holders(child);
    });
  }

  const pen = document.createElement("canvas").getContext("2d");

  function fontOf(style: CSSStyleDeclaration) {
    return `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  }

  function typeToken(style: CSSStyleDeclaration) {
    const family = style.fontFamily.split(",")[0]?.replaceAll(/["']/gu, "").trim() ?? "";
    return `${family} ${style.fontSize} ${style.fontWeight} ${style.lineHeight}`;
  }

  /** The text that carries a part: its longest run of words, so a number before a title isn't it. */
  function mainText(element: Element): Text | null {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (
        node instanceof Text &&
        node.textContent?.trim() &&
        node.parentElement &&
        present(node.parentElement)
      ) {
        nodes.push(node);
      }
    }

    return (
      nodes.toSorted(
        (one, other) =>
          (other.textContent?.trim().length ?? 0) - (one.textContent?.trim().length ?? 0),
      )[0] ?? null
    );
  }

  function firstText(element: Element): Text | null {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (
        node instanceof Text &&
        node.textContent?.trim() &&
        node.parentElement &&
        present(node.parentElement)
      ) {
        return node;
      }
    }

    return null;
  }

  /**
   * The first line's baseline: the top of its first glyph run plus the font's ascent. It matched a
   * zero-size inline-block marker to 0.00 px on Geist and Geist Mono, 12 to 24 px, one and two
   * lines, and needs no change to the page, so a text that is a flex item reads right too.
   */
  function baselineOf(text: Text): number | null {
    const range = document.createRange();
    range.selectNodeContents(text);
    const first = [...range.getClientRects()].find((rect) => rect.width > 0);
    const style = text.parentElement ? getComputedStyle(text.parentElement) : null;

    if (!first || !style || !pen) {
      return null;
    }

    pen.font = fontOf(style);
    const metrics = pen.measureText(text.data.trim());
    const content = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    return first.top + (first.height - content) / 2 + metrics.fontBoundingBoxAscent;
  }

  /** The characters the primary face's own `@font-face` ranges cover: it draws them, no fallback does. */
  function primaryRanges(style: CSSStyleDeclaration): [number, number][] {
    const family = style.fontFamily.split(",")[0]?.replaceAll(/["']/gu, "").trim() ?? "";

    return [...document.fonts]
      .filter((face) => face.family.replaceAll(/["']/gu, "") === family)
      .flatMap((face) => face.unicodeRange.split(","))
      .flatMap((range): [number, number][] => {
        const [low = "", high = low] = range.trim().replace(/^U\+/iu, "").split("-");
        const start = Number.parseInt(low.replaceAll("?", "0"), 16);
        const end = Number.parseInt(high.replaceAll("?", "F"), 16);
        return Number.isNaN(start) || Number.isNaN(end) ? [] : [[start, end]];
      });
  }

  /**
   * A system face (the auth pages' `ui-sans-serif`) has no `@font-face` of its own: the platform's
   * face draws Latin, Greek and Cyrillic, capitals included, and the canvas resolves the same face.
   */
  const SYSTEM_FACES = new Set([
    "-apple-system",
    "blinkmacsystemfont",
    "sans-serif",
    "serif",
    "system-ui",
    "ui-monospace",
    "ui-sans-serif",
    "ui-serif",
  ]);

  const CAPITAL_SCRIPTS =
    /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u;

  function drawnByPrimary(text: string, style: CSSStyleDeclaration) {
    const family = style.fontFamily.split(",")[0]?.replaceAll(/["']/gu, "").trim() ?? "";

    if (SYSTEM_FACES.has(family.toLowerCase())) {
      return CAPITAL_SCRIPTS.test(text);
    }

    const ranges = primaryRanges(style);

    const codes: number[] = [];

    // A string iterates by code point, so a character past the basic plane is one.
    for (const character of text) {
      if (!/\s/u.test(character)) {
        codes.push(character.codePointAt(0) ?? 0);
      }
    }

    return (
      ranges.length > 0 &&
      codes.every((code) => ranges.some(([start, end]) => code >= start && code <= end))
    );
  }

  function capHeight(style: CSSStyleDeclaration): number | null {
    if (!pen) {
      return null;
    }

    pen.font = fontOf(style);
    return pen.measureText("H").actualBoundingBoxAscent;
  }

  /** Scripts with no capitals, set on their ideographic face: Han and kana, and Hangul. */
  const HAN_KANA = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const HANGUL = /\p{Script=Hangul}/u;

  /**
   * A script with no capitals is centered by its ideographic face, the box its glyphs are drawn
   * in, not by a string's ink, which differs between "一" and "書". The union of several
   * full-frame glyphs uses the same fallback fonts without depending on where one glyph sits.
   */
  function ideographicFace(text: string, style: CSSStyleDeclaration) {
    const glyphs = HANGUL.test(text) ? "국한활" : HAN_KANA.test(text) && "国書鬱";

    if (!pen || !glyphs) {
      return null;
    }

    pen.font = fontOf(style);
    const metrics = pen.measureText(glyphs);
    return { ascent: metrics.actualBoundingBoxAscent, descent: metrics.actualBoundingBoxDescent };
  }

  function textMetrics(
    element: Element,
  ): Pick<
    CaptureElement,
    "baseline" | "capBottom" | "capTop" | "firstLine" | "lines" | "text" | "textBox" | "type"
  > {
    const first = firstText(element);
    const main = mainText(element) ?? first;

    if (!first || !main?.parentElement) {
      return {};
    }

    const rects = [...element.querySelectorAll("*"), element]
      .flatMap((node) => [...node.childNodes])
      .filter(
        (node) =>
          node.nodeType === Node.TEXT_NODE &&
          node.textContent?.trim() &&
          node.parentElement &&
          present(node.parentElement),
      )
      .flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
      });

    const top = Math.min(...rects.map((rect) => rect.top));
    const line = union(rects.filter((rect) => rect.top < top + rect.height / 2));
    const style = getComputedStyle(first.parentElement ?? element);
    const base = baselineOf(first);
    // The cap height is the primary face's: a text another face draws has no capitals to read.
    const cap = drawnByPrimary(first.data, style) ? capHeight(style) : null;
    const face = cap === null ? ideographicFace(first.data, style) : null;
    const box = cap === null ? face : { ascent: cap, descent: 0 };

    return {
      baseline: base === null ? "not measured" : base + scrollY,
      capBottom: base === null || box === null ? "not measured" : base + box.descent + scrollY,
      capTop: base === null || box === null ? "not measured" : base - box.ascent + scrollY,
      ...(box ? { textBox: face ? ("ideographic face" as const) : ("capitals" as const) } : {}),
      ...(line ? { firstLine: bounds(line) } : {}),
      lines: lineCount(rects),
      text: (main.textContent ?? "").trim().slice(0, LABEL_LENGTH),
      type: typeToken(getComputedStyle(main.parentElement)),
    };
  }

  /** Rects of one line overlap by more than half; a mono number and its title's words are one line. */
  function lineCount(rects: DOMRect[]) {
    const lines: DOMRect[] = [];

    for (const rect of rects.toSorted((one, other) => one.top - other.top)) {
      const last = lines.at(-1);

      if (!last || rect.top >= last.top + last.height / 2) {
        lines.push(rect);
      }
    }

    return lines.length;
  }

  /** A `display: contents` element has no box: it is there when what it holds draws. */
  function isContents(element: Element) {
    return getComputedStyle(element).display === "contents";
  }

  /**
   * It, or what it holds, draws: a group with no box of its own (`display: contents`, or no height
   * with its rows overflowing) is there by its rows. Hidden content, such as a closed `details`,
   * draws nothing and stays out.
   */
  function present(element: Element) {
    return shown(element) || inkOf(element) !== null;
  }

  /** Its own box, or what it draws where it has no box of its own. */
  function boxOf(element: Element): Rect {
    const own = isContents(element) || !shown(element) ? inkOf(element) : null;
    return own ?? element.getBoundingClientRect();
  }

  function isRtl(element: Element) {
    return getComputedStyle(element).direction === "rtl";
  }

  /** Where its content ends: the right edge, or the left one in a right-to-left layout. */
  function contentEnd(element: Element) {
    const box = boxOf(element);
    const style = getComputedStyle(element);
    const { pixels } = globalThis.zoonkPage;

    return isRtl(element)
      ? box.left + pixels(style.paddingLeft) + pixels(style.borderLeftWidth)
      : box.right - pixels(style.paddingRight) - pixels(style.borderRightWidth);
  }

  /** The middle of what a row lays out, inside a divider's border and its padding. */
  function contentMiddle(element: Element) {
    const box = boxOf(element);
    const style = getComputedStyle(element);
    const { pixels } = globalThis.zoonkPage;
    const top = box.top + pixels(style.borderTopWidth) + pixels(style.paddingTop);
    const bottom = box.bottom - pixels(style.borderBottomWidth) - pixels(style.paddingBottom);
    return (top + bottom) / 2;
  }

  /** A row that holds a nested group or an open fold is its own line above that content. */
  function rowMiddle(row: Element, groups: string) {
    const nested = [...row.querySelectorAll(`${groups}, ${FOLD_PANEL}`)].find((part) =>
      present(part),
    );

    if (!nested) {
      return contentMiddle(row);
    }

    const top = boxOf(row).top + globalThis.zoonkPage.pixels(getComputedStyle(row).paddingTop);
    return (top + boxOf(nested).top) / 2;
  }

  /** A row wrapped in `display: contents` is its children. */
  function expandRows(element: Element): Element[] {
    return isContents(element)
      ? [...element.children].flatMap((child) => expandRows(child))
      : [element];
  }

  function flowGap(parent: Element) {
    const style = getComputedStyle(parent);
    const { pixels } = globalThis.zoonkPage;

    if (!/flex|grid/u.test(style.display)) {
      return 0;
    }

    return pixels(
      style.flexDirection.startsWith("row") && style.display.includes("flex")
        ? style.columnGap
        : style.rowGap,
    );
  }

  /** A row's unit in the group's flow: itself, or the ancestor that is a child of `parent`. */
  function unitIn(row: Element, group: Element) {
    let unit = row;

    while (
      unit.parentElement &&
      unit.parentElement !== group &&
      !unit.parentElement.matches("ol, ul")
    ) {
      unit = unit.parentElement;
    }

    return unit;
  }

  const PARTS: Part[] = ["mark", "lead", "label", "note", "value", "end", "band"];
  /** Room held inside `root` by something that draws nothing, named for a finding to point at. */
  function holderElements(
    root: Element,
    ids: { group: string; piece: string; prefix: string; row: string | null },
    skip: (holder: Element) => boolean = () => false,
  ) {
    return holders(root)
      .filter((holder) => !skip(holder))
      .map((holder, index): CaptureElement => ({
        bounds: bounds(holder.getBoundingClientRect()),
        group: ids.group,
        id: `${ids.prefix}.holder${index}`,
        ink: null,
        name: name(holder),
        part: "holder",
        piece: ids.piece,
        row: ids.row,
      }));
  }

  type Read = {
    bar: Element | null;
    group: Element;
    groupId: string;
    piece: WebPiece;
    pieceName: string;
    rows: Element[];
  };

  /** The row each element belongs to: the nearest of the group's rows around it. */
  function ownerRow(element: Element, rows: Element[]) {
    let owner: Element | null = element;

    while (owner && !rows.includes(owner)) {
      owner = owner.parentElement;
    }

    return owner;
  }

  function readParts(read: Read, row: Element, rowId: string): CaptureElement[] {
    return PARTS.flatMap((part) => {
      const selector = read.piece.parts[part];

      if (!selector) {
        return [];
      }

      // `:scope` is the row itself: a top bar's action is its own label.
      const matches = selector === ":scope" ? [row] : [...row.querySelectorAll(selector)];

      // A row's parts stop at its own fold. Rows inside the panel can have parts of their own.
      const found = matches.filter(
        (element) =>
          ownerRow(element, read.rows) === row &&
          element.closest(read.piece.group) === read.group &&
          !row.contains(element.closest(FOLD_PANEL)) &&
          present(element) &&
          !matches.some((other) => other !== element && other.contains(element)),
      );

      return found.map((element, index): CaptureElement => {
        const control = part === "end" ? element.closest("button, [data-slot=button]") : null;

        const framed =
          control &&
          control !== row &&
          row.contains(control) &&
          globalThis.zoonkPage.paints(control);

        const visible = framed ? control : element;

        const ink = inkOf(
          visible,
          (child) => part !== "value" || !child.matches("[data-slot=week-rings-today]"),
        );

        const isText = part !== "mark" && part !== "end";

        return {
          bounds: bounds(boxOf(visible)),
          group: read.groupId,
          id: `${rowId}.${part}${index}`,
          ink: ink ? bounds(ink) : null,
          name: name(visible),
          part,
          piece: read.pieceName,
          row: rowId,
          ...(isText && ink ? textMetrics(element) : {}),
        };
      });
    });
  }

  /** A piece's parts outside its rows, placed in the group itself. */
  function groupParts(read: Read): CaptureElement[] {
    return PARTS.flatMap((part) => {
      const selector = read.piece.groupParts?.[part];

      const element = selector
        ? [...read.group.querySelectorAll(selector)].find((found) => present(found))
        : undefined;

      if (!element) {
        return [];
      }

      const ink = inkOf(element);

      return [
        {
          bounds: bounds(boxOf(element)),
          group: read.groupId,
          id: `${read.groupId}.${part}`,
          ink: ink ? bounds(ink) : null,
          name: name(element),
          part,
          piece: read.pieceName,
          row: null,
          ...(part !== "mark" && part !== "end" && part !== "band" && ink
            ? textMetrics(element)
            : {}),
        },
      ];
    });
  }

  function readRow(
    read: Read,
    row: Element,
    rowIndex: number,
    flows: (Element | null)[],
  ): CaptureElement[] {
    const { pixels } = globalThis.zoonkPage;
    const rowId = `${read.groupId}.${rowIndex}`;
    pinnedRows.set(rowId, row);
    const unit = unitIn(row, read.group);
    const chain: Element[] = [];

    for (
      let link: Element | null = row;
      link && link !== unit.parentElement;
      link = link.parentElement
    ) {
      chain.push(link);
    }

    const outerSpace = (side: "Bottom" | "Top", neighbor: Element | undefined) =>
      chain.reduce((total, link) => {
        if (isContents(link) || (neighbor && link.contains(neighbor))) {
          return total;
        }

        const style = getComputedStyle(link);
        const margin = pixels(style[`margin${side}`]);
        const padding = pixels(style[`padding${side}`]);
        const border = pixels(style[`border${side}Width`]);
        return total + margin + (link === row ? 0 : padding + border);
      }, 0);

    const rowInk = inkOf(row);

    return [
      {
        bounds: bounds(boxOf(row)),
        endEdge: (read.bar ? read.bar.getBoundingClientRect().right : contentEnd(row)) + scrollX,
        flow: `${read.groupId}.${flows.indexOf(unit.parentElement)}`,
        gapBefore: unit.parentElement ? flowGap(unit.parentElement) : 0,
        group: read.groupId,
        id: rowId,
        ink: rowInk ? bounds(rowInk) : null,
        margins: [
          outerSpace("Top", read.rows[rowIndex - 1]),
          outerSpace("Bottom", read.rows[rowIndex + 1]),
        ],
        middle: rowMiddle(row, read.piece.group) + scrollY,
        name: name(row),
        // The row the learner is on (current, picked, highlighted) may set its words apart.
        ...(row.matches("[aria-current], [data-highlighted], [aria-selected=true]") ||
        row.querySelector("[aria-current]")
          ? { current: true }
          : {}),
        part: "row",
        piece: read.pieceName,
        row: null,
      },
      ...readParts(read, row, rowId),
      ...holderElements(row, {
        group: read.groupId,
        piece: read.pieceName,
        prefix: rowId,
        row: rowId,
      }),
    ];
  }

  /**
   * A cell of a grid laid out in two columns or more with something beside it: a side column
   * beside a hero or a list. A lone cell in such a grid (#13's "More") leaves the rest empty, so
   * it isn't a column of its own.
   */
  function isGridCell(element: Element) {
    const parent = element.parentElement;

    if (!parent || isContents(element) || !getComputedStyle(parent).display.endsWith("grid")) {
      return false;
    }

    const box = element.getBoundingClientRect();

    return (
      getComputedStyle(parent).gridTemplateColumns.trim().split(/\s+/u).length > 1 &&
      [...parent.children].some((other) => {
        const beside = other.getBoundingClientRect();

        return (
          other !== element && shown(other) && beside.top < box.bottom && box.top < beside.bottom
        );
      })
    );
  }

  /**
   * The closest column an element sits in, past columns that draw no box of their own: a declared
   * one, a grid's cell where a grid splits the page (the course page's plan beside its hero, the
   * catalog's courses beside their categories), which craft calls a column of its own, or a card
   * that holds it (Buddy's missions).
   */
  function columnOf(element: Element, band?: Element) {
    let column = band ?? element.parentElement?.closest(columns) ?? null;

    while (column && isContents(column)) {
      column = column.parentElement?.closest(columns) ?? null;
    }

    // A cell holds what it lays out; what is positioned (the course page's route rail) is drawn
    // on the page, so it keeps the page's column.
    if (["absolute", "fixed"].includes(getComputedStyle(element).position)) {
      return column;
    }

    // A cell is a column only inside its own: one that passes the page's column (a fixed track
    // too wide for it) can't excuse what it holds from the page's edge.
    const within = (cell: Element) => {
      if (!column) {
        return true;
      }

      const outer = edgesOf(column, cell);
      const box = cell.getBoundingClientRect();
      return box.left >= outer.left - 1 && box.right <= outer.right + 1;
    };

    // A card (a box drawn on all four sides) lays out what it holds inside its own padding. A box as
    // wide as the window is the page's own background (a frame whose page color isn't the body's).
    const isCard = (cell: Element) =>
      cell.getBoundingClientRect().width < innerWidth - 1 &&
      globalThis.zoonkPage.paints(cell, ["top", "right", "bottom", "left"]);

    for (let cell = element.parentElement; cell && cell !== column; cell = cell.parentElement) {
      if (
        (isGridCell(cell) || isCard(cell)) &&
        (!column || column.contains(cell)) &&
        within(cell)
      ) {
        return isCard(cell) ? (paddedSection(element, cell) ?? cell) : cell;
      }
    }

    return column;
  }

  /**
   * A card with no side padding of its own lays out its content in sections that pad it (the
   * example plans' head and day, a sheet's body): the outermost one across the card is the column.
   */
  function paddedSection(element: Element, card: Element) {
    const { pixels } = globalThis.zoonkPage;
    const style = getComputedStyle(card);

    if (pixels(style.paddingLeft) > 0 || pixels(style.paddingRight) > 0) {
      return null;
    }

    const inner = card.getBoundingClientRect();
    let section: Element | null = null;

    for (let cell = element.parentElement; cell && cell !== card; cell = cell.parentElement) {
      const box = cell.getBoundingClientRect();
      const own = getComputedStyle(cell);

      if (
        box.left <= inner.left + pixels(style.borderLeftWidth) + 1 &&
        box.right >= inner.right - pixels(style.borderRightWidth) - 1 &&
        (pixels(own.paddingLeft) > 0 || pixels(own.paddingRight) > 0)
      ) {
        section = cell;
      }
    }

    return section;
  }

  // A measure is rems and pixels, so one value draws one width wherever it's set.
  const measured = new Map<string, number | null>();

  /**
   * The width a page gives its content (`--page-measure`, a form's or a list and its pane's) at
   * `container`, or null where it sets none: a length as written, else as a hidden box draws it.
   */
  function measureOf(container: Element) {
    const value = getComputedStyle(container).getPropertyValue("--page-measure").trim();

    if (!value) {
      return null;
    }

    const length = /^(?<px>\d+(?:\.\d+)?)px$/u.exec(value)?.groups?.px;

    if (length) {
      return Number(length);
    }

    if (!measured.has(value)) {
      const ruler = document.createElement("div");

      ruler.style.cssText =
        "position:absolute;visibility:hidden;height:0;width:var(--page-measure)";

      container.append(ruler);
      const { width } = ruler.getBoundingClientRect();
      ruler.remove();
      measured.set(value, width > 0 ? width : null);
    }

    return measured.get(value) ?? null;
  }

  /**
   * A column's content edges, and its frame with the gutter. The end is the column's padding box,
   * or the page's measure where one is set over `element` (a page may set it below the column).
   */
  function edgesOf(column: Element, element: Element) {
    const frame = column.getBoundingClientRect();
    const style = getComputedStyle(column);
    const { pixels } = globalThis.zoonkPage;
    // A sheet of paper drawn smaller (`zoom`) has a smaller margin than its style says.
    const zoom = column.currentCSSZoom;
    const left = frame.left + pixels(style.paddingLeft) * zoom;
    const right = frame.right - pixels(style.paddingRight) * zoom;
    const measure = measureOf(element.parentElement ?? column);

    const grid = element.parentElement;
    const own = getComputedStyle(element);

    if (grid && isGridCell(element) && !["absolute", "fixed"].includes(own.position)) {
      const layout = getComputedStyle(grid);
      const tracks = layout.gridTemplateColumns.trim().split(/\s+/u);
      const start = Number(own.gridColumnStart);
      const end = own.gridColumnEnd;

      if (
        Number.isInteger(start) &&
        start > 0 &&
        start <= tracks.length &&
        (!end || end === "auto" || end === String(start + 1) || end === "span 1") &&
        tracks.every((track) => /^\d+(?:\.\d+)?px$/u.test(track))
      ) {
        const gap = pixels(layout.columnGap);

        const trackLeft =
          grid.getBoundingClientRect().left +
          pixels(layout.borderLeftWidth) +
          pixels(layout.paddingLeft) +
          tracks.slice(0, start - 1).reduce((sum, track) => sum + pixels(track) + gap, 0);

        const trackRight = trackLeft + pixels(tracks[start - 1] ?? "0");

        if (trackLeft >= left - 1 && trackRight <= right + 1) {
          return { frame, left: trackLeft, right: trackRight };
        }
      }
    }

    return { frame, left, right: measure === null ? right : Math.min(right, left + measure) };
  }

  const declaredGroups = pieces.map(({ web: piece }) => piece.group).join(", ");

  /** The pinned bar a group is drawn in, which carries it over the page (`pinned.N`). */
  function pinnedIn(group: Element): Pick<CaptureElement, "pinnedIn"> {
    const index = pinnedShown.findIndex((bar) => bar.contains(group));
    return index === -1 ? {} : { pinnedIn: `pinned.${index}` };
  }

  /** A group no other declared group holds starts and ends on its column's edges (`spanLeads`). */
  function columnFields(group: Element): Pick<CaptureElement, "column" | "frame"> {
    const column = group.parentElement?.closest(declaredGroups) ? null : columnOf(group);

    if (!column) {
      return {};
    }

    const edges = edgesOf(column, group);

    return {
      column: [edges.left + scrollX, edges.right + scrollX],
      frame: [edges.frame.left + scrollX, edges.frame.right + scrollX],
    };
  }

  function readGroup(
    pieceName: string,
    piece: WebPiece,
    group: Element,
    groupIndex: number,
  ): CaptureElement[] {
    const groupId = `${pieceName}.${groupIndex}`;

    const isRowOf = (row: Element) =>
      row.closest(piece.group) === group || row.parentElement?.closest(piece.group) === group;

    const listed = piece.rows === ":scope" ? [group] : [...group.querySelectorAll(piece.rows)];

    const candidates = listed
      .flatMap((row) => expandRows(row))
      .flatMap((row) => {
        const inner = piece.nested ? [...row.querySelectorAll(piece.nested)] : [];
        return inner.length > 0 ? inner : [row];
      })
      .filter(
        (row) => isRowOf(row) && !["absolute", "fixed"].includes(getComputedStyle(row).position),
      );

    const rows = candidates.filter(
      (row) =>
        present(row) &&
        !candidates.some((other) => other !== row && other.contains(row)) &&
        (!piece.words || firstText(row) !== null),
    );

    if (piece.words && rows.length === 0) {
      return [];
    }

    const bar = piece.bar ? group.querySelector(piece.bar) : null;
    const groupInk = inkOf(group);
    const read = { bar, group, groupId, piece, pieceName, rows };
    const flows = [...new Set(rows.map((row) => unitIn(row, group).parentElement))];
    const drawnBox = group.getBoundingClientRect();

    // Layout sizes are whole pixels, so a drawn size more than one off is a transform or a zoom.
    const scaled =
      group instanceof HTMLElement &&
      !isContents(group) &&
      ((group.offsetWidth > 0 && Math.abs(drawnBox.width - group.offsetWidth) > 1) ||
        (group.offsetHeight > 0 && Math.abs(drawnBox.height - group.offsetHeight) > 1));

    return [
      {
        bounds: bounds(boxOf(group)),
        ...(scaled
          ? { layoutScale: Math.round((drawnBox.width / group.offsetWidth) * 100) / 100 }
          : {}),
        ...(isRtl(group) ? { direction: "rtl" as const } : {}),
        // A control holding a glyph and its words isn't a list that reaches its column's end.
        ...(piece.rows === ":scope" ? {} : columnFields(group)),
        endEdge: (bar ? bar.getBoundingClientRect().right : contentEnd(group)) + scrollX,
        group: null,
        id: groupId,
        ...pinnedIn(group),
        ink: groupInk ? bounds(groupInk) : null,
        name: name(group.getAttribute("aria-label") ? group : (rows[0] ?? group)),
        part: "group",
        piece: pieceName,
        row: null,
      },
      ...groupParts(read),
      ...rows.flatMap((row, rowIndex) => readRow(read, row, rowIndex, flows)),
      // Between rows: what holds room in the group outside every row.
      ...holderElements(
        group,
        { group: groupId, piece: pieceName, prefix: groupId, row: null },
        (holder) => rows.some((row) => row.contains(holder) || holder.contains(row)),
      ),
    ];
  }

  /** The bar's own clipping ancestor or surface. A modal scroll lock on body is document CSS. */
  function scrollerOf(bar: Element): Element {
    const sticky = getComputedStyle(bar).position === "sticky";

    for (
      let holder = bar.parentElement;
      holder && holder !== document.body;
      holder = holder.parentElement
    ) {
      if (
        holder.matches(surfaces) ||
        (sticky && ["auto", "hidden", "scroll"].includes(getComputedStyle(holder).overflowY))
      ) {
        return holder;
      }
    }

    return document.documentElement;
  }

  // Only at the scroll's end can the page be judged for what it leaves under a pinned bar.
  function atScrollEnd(bar: Element): boolean {
    const scroller = scrollerOf(bar);

    return scroller === document.documentElement
      ? scrollY + innerHeight >= scroller.scrollHeight - 1
      : scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
  }

  const pinnedShown = [...document.querySelectorAll(pinnedBars)].filter(
    (bar) =>
      present(bar) &&
      ["fixed", "sticky"].includes(getComputedStyle(bar).position) &&
      atScrollEnd(bar),
  );

  const elements = pieces.flatMap(({ name: pieceName, web: piece }) =>
    [...document.querySelectorAll(piece.group)]
      .filter((group) => present(group))
      .flatMap((group, groupIndex) => readGroup(pieceName, piece, group, groupIndex)),
  );

  /**
   * Every drawn box that passes its column (craft E7): a row's highlight (its `::before` fill, or a
   * fill on a current or highlighted row), a hairline, a picture, or any other box, with the
   * column's content edges and its frame (the column with its gutter). The closest column that
   * draws a box is the box's own; the bottom bar reaches the frame by design and isn't read.
   */
  const chain = (element: Element): Element[] =>
    element.parentElement ? [element, ...chain(element.parentElement)] : [element];

  /** What the boxes clipping an element (it included) leave shown, on each axis they clip. */
  const shownArea = (element: Element): Rect =>
    chain(element).reduce(
      (clipped, clipping) => {
        const style = getComputedStyle(clipping);
        const clip = clipping.getBoundingClientRect();
        const across = style.overflowX !== "visible";
        const down = style.overflowY !== "visible";

        return {
          bottom: down ? Math.min(clipped.bottom, clip.bottom) : clipped.bottom,
          left: across ? Math.max(clipped.left, clip.left) : clipped.left,
          right: across ? Math.min(clipped.right, clip.right) : clipped.right,
          top: down ? Math.max(clipped.top, clip.top) : clipped.top,
        };
      },
      { bottom: Infinity, left: -Infinity, right: Infinity, top: -Infinity },
    );

  /**
   * Which sides a strip continues past, measured as the strip measures itself: `HorizontalScroll`
   * fades from its children's boxes, since `scrollWidth` rounds and reads a strip 1.5px wider than
   * its room as one that fits while it fades and scrolls. Before it hydrates it draws no fade, and
   * nothing is under one.
   */
  const continues = (scroller: HTMLElement) => {
    if (scroller.matches("[data-slot=horizontal-scroll] > *")) {
      const room = scroller.getBoundingClientRect();
      const boxes = Array.from(scroller.children, (child) => child.getBoundingClientRect());
      const faded = getComputedStyle(scroller).maskImage !== "none";

      return {
        left: faded && boxes.some((box) => box.left < room.left - 1),
        right: faded && boxes.some((box) => box.right > room.right + 1),
      };
    }

    // Right to left, a strip starts at its right end and scrolls into negative values.
    const rest = scroller.scrollWidth - scroller.clientWidth;
    const rtl = getComputedStyle(scroller).direction === "rtl";
    const scrolled = rtl ? -scroller.scrollLeft : scroller.scrollLeft;
    const towardStart = scrolled > 1;
    const towardEnd = scrolled < rest - 1;

    return { left: rtl ? towardEnd : towardStart, right: rtl ? towardStart : towardEnd };
  };

  /**
   * Where a strip that scrolls sideways (`HorizontalScroll`, `SidewaysScroll`) continues, it fades
   * past the column, the sign that it scrolls: what passes the column on that side is under the fade.
   */
  const unfaded = (element: Element, area: Rect, edges: { left: number; right: number }) => {
    const scroller = element.closest(
      "[data-slot=horizontal-scroll] > *,[data-slot=sideways-scroll]",
    );

    if (!(scroller instanceof HTMLElement)) {
      return area;
    }

    const { left, right } = continues(scroller);

    return {
      ...area,
      left: left ? Math.max(area.left, edges.left) : area.left,
      right: right ? Math.min(area.right, edges.right) : area.right,
    };
  };

  function readBleeds(): CaptureElement[] {
    const PAST = 1;
    const HAIRLINE = 2;
    const { pixels } = globalThis.zoonkPage;

    const currentTab = (element: Element): boolean => {
      const parent = element.parentElement;
      const list = parent?.matches("li") ? parent.parentElement : parent;

      if (!list?.matches("[role=tablist], [data-slot=tabs-list], [data-tabs]")) {
        return false;
      }

      return element.matches("[role=tab]")
        ? element.getAttribute("aria-selected") === "true"
        : element.matches("a[href][aria-current]:not([aria-current=false])");
    };

    const beforeFill = (element: Element): Rect | null => {
      const pseudo = getComputedStyle(element, "::before");

      if (
        pseudo.content === "none" ||
        pseudo.position !== "absolute" ||
        globalThis.zoonkPage.rgba(pseudo.backgroundColor)[3] === 0
      ) {
        return null;
      }

      const box = element.getBoundingClientRect();

      return {
        bottom: box.bottom - pixels(pseudo.bottom),
        left: box.left + pixels(pseudo.left),
        right: box.right - pixels(pseudo.right),
        top: box.top + pixels(pseudo.top),
      };
    };

    const strokes = (style: CSSStyleDeclaration, side: string) =>
      pixels(style.getPropertyValue(`border-${side}-width`)) > 0 &&
      globalThis.zoonkPage.rgba(style.getPropertyValue(`border-${side}-color`))[3] > 0;

    /** A border on the top or the bottom alone: a rule drawn across the element at that edge. */
    const ruleOf = (element: Element): Rect | null => {
      const style = getComputedStyle(element);
      const drawn = (side: string) => strokes(style, side);

      // A rule on the top or the bottom alone, whatever the sides draw: a grid's middle tile draws
      // its dividers too, and its part of the row's hairline is still that hairline.
      if (drawn("top") === drawn("bottom")) {
        return null;
      }

      const box = element.getBoundingClientRect();

      const width = pixels(
        style.getPropertyValue(drawn("top") ? "border-top-width" : "border-bottom-width"),
      );

      return drawn("top")
        ? { bottom: box.top + width, left: box.left, right: box.right, top: box.top }
        : { bottom: box.bottom, left: box.left, right: box.right, top: box.bottom - width };
    };

    /**
     * The rules a positioned element draws on its `::before` or `::after`, a top or a bottom border
     * (the catalog's last tile carrying its row's line on to the grid's end), as much of them as the
     * boxes clipping it show.
     */
    const pseudoRules = (element: Element): Rect[] => {
      if (getComputedStyle(element).position === "static") {
        return [];
      }

      const box = element.getBoundingClientRect();

      return (["::before", "::after"] as const).flatMap((which): Rect[] => {
        const pseudo = getComputedStyle(element, which);
        const top = strokes(pseudo, "top");

        if (
          pseudo.content === "none" ||
          pseudo.position !== "absolute" ||
          top === strokes(pseudo, "bottom")
        ) {
          return [];
        }

        // Its whole size, borders included, however its box is sized.
        const outer = (size: "height" | "width", sides: [string, string]) =>
          pixels(pseudo.getPropertyValue(size)) +
          (pseudo.boxSizing === "border-box"
            ? 0
            : sides.reduce(
                (total, side) =>
                  total +
                  pixels(pseudo.getPropertyValue(`padding-${side}`)) +
                  pixels(pseudo.getPropertyValue(`border-${side}-width`)),
                0,
              ));

        const left = box.left + element.clientLeft + pixels(pseudo.left);
        const y = box.top + element.clientTop + pixels(pseudo.top);
        const stroke = top ? "border-top-width" : "border-bottom-width";
        const width = pixels(pseudo.getPropertyValue(stroke));
        const from = top ? y : y + outer("height", ["top", "bottom"]) - width;

        const right = left + outer("width", ["left", "right"]);
        return [{ bottom: from + width, left, right, top: from }];
      });
    };

    /** The part of `box` an area shows, or null where none of it shows. */
    const within = (area: Rect, box: Rect | null): Rect | null => {
      if (!box) {
        return null;
      }

      const part = {
        bottom: Math.min(box.bottom, area.bottom),
        left: Math.max(box.left, area.left),
        right: Math.min(box.right, area.right),
        top: Math.max(box.top, area.top),
      };

      return part.right > part.left && part.bottom > part.top ? part : null;
    };

    /** A box's left and right strokes, where it isn't drawn on all four sides. */
    const sidesOf = (element: Element): Rect[] => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();

      return (["left", "right"] as const).flatMap((side): Rect[] => {
        const width = pixels(style.getPropertyValue(`border-${side}-width`));
        const color = globalThis.zoonkPage.rgba(style.getPropertyValue(`border-${side}-color`));

        if (width <= 0 || color[3] === 0) {
          return [];
        }

        const left = side === "left" ? box.left : box.right - width;
        return [{ bottom: box.bottom, left, right: left + width, top: box.top }];
      });
    };

    /** What a control draws inside its box: its glyph's and its words' ink. */
    const contentInk = (element: Element): Rect | null => {
      const texts = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
        .flatMap((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...range.getClientRects()].filter((rect) => rect.width > 0);
        });

      return union([...texts, ...[...element.children].flatMap((child) => inkOf(child) ?? [])]);
    };

    /**
     * A control with no outline hangs its hover box past the column so its glyph's ink sits on the
     * edge (craft's deliberate choices): its box, filled while hovered or open, is read by that ink.
     */
    const isGhost = (element: Element) =>
      element.matches("a, button, [role=button]") &&
      getComputedStyle(element).getPropertyValue("--button-variant").trim() === "ghost";

    type Kind = NonNullable<CaptureElement["kind"]>;

    const kindOf = (element: Element, box: Rect): Kind => {
      if (element.matches("img, video, canvas, picture")) {
        return "picture";
      }

      return Math.min(box.right - box.left, box.bottom - box.top) <= HAIRLINE ? "hairline" : "box";
    };

    const read = [...document.querySelectorAll(`:is(${columns}) *`)].flatMap(
      (element, index): { fill: CaptureElement; passing: boolean }[] => {
        const column = columnOf(element);

        if (!column || !shown(element) || element.closest("[data-slot=bottom-bar]")) {
          return [];
        }

        const edges = edgesOf(column, element);

        const passes = (box: Rect) =>
          edges.left - box.left > PAST || box.right - edges.right > PAST;

        // Only what shows: a strip that scrolls sideways (a calendar) clips the cells past its edge.
        const area = unfaded(element, shownArea(element), edges);
        const shows = (box: Rect | null) => within(area, box);
        const highlight = shows(beforeFill(element));

        const ghostInk = isGhost(element) ? contentInk(element) : null;
        const controlBox = element.getBoundingClientRect();

        const hangEdges: ("end" | "start")[] = [
          ...(controlBox.left < edges.left - PAST ? ["start" as const] : []),
          ...(controlBox.right > edges.right + PAST ? ["end" as const] : []),
        ];

        const ghostMiss =
          ghostInk &&
          hangEdges.some(
            (edge) =>
              Math.abs(
                edge === "start" ? ghostInk.left - edges.left : ghostInk.right - edges.right,
              ) > PAST,
          );

        const ownBox = globalThis.zoonkPage.paints(element, ["top", "right", "bottom", "left"])
          ? shows(isGhost(element) ? ghostInk : controlBox)
          : null;

        const line = ownBox ? null : shows(ruleOf(element));

        // A row under the pointer draws its hover fill, the same highlight (craft E7), so a capture
        // taken while a row is hovered judges that fill as one: even, and by the kit's 10 at most.
        // A kit button's fill is its own at rest, so hovering one never makes it a row.
        const current =
          element.matches(
            "[aria-current]:not([aria-current=false]), [data-highlighted], [aria-selected=true]",
          ) ||
          (element.matches(":hover") &&
            element.matches("a[href], button, [role=button]") &&
            !getComputedStyle(element).getPropertyValue("--button-variant").trim());

        // The current tab's own fill: a selected tab, or the current page's link, as an item of
        // the tab list. A hovered menu item or anything else a tab list holds is a highlight.
        const lit: Kind = currentTab(element) ? "tab" : "highlight";

        // Every rule, passing or not: a line is judged whole, so a part inside the column that
        // touches one passing it (a grid's middle tile) is part of that line.
        const found: { box: Rect; kind: Kind; passing: boolean }[] = [
          ...(highlight && passes(highlight) ? [{ box: highlight, kind: lit, passing: true }] : []),
          ...(ownBox && (passes(ownBox) || ghostMiss)
            ? [{ box: ownBox, kind: current ? lit : kindOf(element, ownBox), passing: true }]
            : []),
          ...[line, ...pseudoRules(element).map((rule) => shows(rule))]
            .flatMap((rule) => (rule ? [rule] : []))
            .map((rule) => ({ box: rule, kind: "hairline" as const, passing: passes(rule) })),
          // A tile's top stroke joins its row's line; its sides are still strokes on the page.
          ...(ownBox ? [] : sidesOf(element).flatMap((side) => shows(side) ?? []))
            .filter((side) => passes(side))
            .map((side) => ({ box: side, kind: "box" as const, passing: true })),
        ];

        return found.map(({ box, kind, passing }, part) => ({
          fill: {
            ...(box === ownBox && ghostMiss ? { hangEdges } : {}),
            bounds: bounds(box),
            column: [edges.left + scrollX, edges.right + scrollX],
            frame: [edges.frame.left + scrollX, edges.frame.right + scrollX],
            group: null,
            id: `fill.${index}.${part}`,
            ink: bounds(box),
            kind,
            name: name(element),
            part: "fill",
            piece: "page",
            row: null,
          },
          passing,
        }));
      },
    );

    const kept = read.filter(({ passing }) => passing).map(({ fill }) => fill);
    let rest = read.filter(({ passing }) => !passing).map(({ fill }) => fill);

    const touches = (one: CaptureElement, other: CaptureElement) =>
      Math.abs(one.bounds[1] - other.bounds[1]) <= PAST &&
      one.bounds[0] <= other.bounds[0] + other.bounds[2] + PAST &&
      other.bounds[0] <= one.bounds[0] + one.bounds[2] + PAST;

    for (let joined = true; joined;) {
      const joining = rest.filter((line) =>
        kept.some((fill) => fill.kind === "hairline" && touches(fill, line)),
      );

      joined = joining.length > 0;
      kept.push(...joining);
      rest = rest.filter((line) => !joining.includes(line));
    }

    return kept;
  }

  const covers = [...document.querySelectorAll(surfaces)].filter((surface) => present(surface));
  const surfaceName = (cover: Element) => `${name(cover)} #${covers.indexOf(cover) + 1}`;

  const shows = (cover: Element, x: number, y: number) => {
    const hit = document.elementFromPoint(x, y);
    return hit !== null && cover.contains(hit);
  };

  /** The surface on top: the one whose own middle the document hits inside it, not the last in order. */
  const exposed = covers.filter((cover) => {
    const box = boxOf(cover);
    return shows(cover, (box.left + box.right) / 2, (box.top + box.bottom) / 2);
  });

  /**
   * Of two surfaces that partly overlap, the declared surface the document shows where they overlap
   * (a third one over both, such as a dialog over a sheet over the page's bar, included); one inside
   * the other is the inner one. Null when the document shows no declared surface there.
   */
  const upper = (one: Element, other: Element): Element | null => {
    if (one.contains(other) || other.contains(one)) {
      return one.contains(other) ? other : one;
    }

    const a = boxOf(one);
    const b = boxOf(other);
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top);
    const bottom = Math.min(a.bottom, b.bottom);

    if (left >= right || top >= bottom) {
      return one;
    }

    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return (hit && covers.findLast((cover) => cover.contains(hit))) ?? null;
  };

  const top = covers.reduce<Element | null | undefined>(
    (current, cover) => (current && cover !== current ? upper(current, cover) : current),
    exposed.at(-1) ?? covers.at(-1),
  );

  const surfaceOf = (element: Element) => {
    const cover = covers.findLast((surface) => surface.contains(element));
    return cover ? surfaceName(cover) : "page";
  };

  const activeSurface = top ? surfaceName(top) : "page";

  const filled = (control: Element) =>
    getComputedStyle(control).getPropertyValue("--button-variant").trim() === "default";

  const actions = [...document.querySelectorAll(controls)]
    .filter((action) => filled(action) && present(action))
    .map((action, index): CaptureElement => {
      // A link's destination, or the action a piece names on its button (`data-action-name`): the
      // same words to the same place offered twice (a page's goal box at its top and its end) are
      // one action. A form's URL doesn't say that: every Server Action form gets the same one.
      const declared = action instanceof HTMLElement ? action.dataset.actionName : undefined;
      const named = declared ? `action:${declared}` : null;
      const target = action instanceof HTMLAnchorElement ? action.href : named;

      return {
        bounds: bounds(boxOf(action)),
        group: null,
        id: `action.${index}`,
        ink: bounds(boxOf(action)),
        name: name(action),
        part: "action",
        piece: "action",
        row: null,
        ...(action.matches(":disabled, [aria-disabled=true]") ? { disabled: true } : {}),
        surface: surfaceOf(action),
        text: globalThis.zoonkPage.label(action),
        ...(target ? { target } : {}),
        variant: "filled",
      };
    });

  const anchored = anchors.flatMap(({ id, web }): CaptureElement[] => {
    const element = [...document.querySelectorAll(web)].find((candidate) => present(candidate));

    if (!element) {
      return [];
    }

    const ink = inkOf(element);

    return [
      {
        anchor: id,
        bounds: bounds(boxOf(element)),
        group: null,
        id: `anchor.${id}`,
        ink: ink ? bounds(ink) : null,
        name: name(element),
        part: "anchor",
        piece: "",
        row: null,
      },
    ];
  });

  function coversRow(bar: Element, row: Element, pinned: Rect) {
    const drawn = boxOf(row);
    const left = Math.max(pinned.left, drawn.left, 0);
    const right = Math.min(pinned.right, drawn.right, innerWidth);
    const overlapTop = Math.max(pinned.top, drawn.top, 0);
    const bottom = Math.min(pinned.bottom, drawn.bottom, innerHeight);

    if (left >= right || overlapTop >= bottom || bar.contains(row) || row.contains(bar)) {
      return false;
    }

    return PINNED_SAMPLE_X.some((fraction) => {
      const [front, ...behind] = document.elementsFromPoint(
        left + (right - left) * fraction,
        (overlapTop + bottom) / 2,
      );

      return front && bar.contains(front) && behind.some((element) => row.contains(element));
    });
  }

  const pinned = pinnedShown.flatMap((bar, index): CaptureElement[] => {
    const surface = surfaceOf(bar);

    if (top === null || surface !== activeSurface) {
      return [];
    }

    const pinnedBox = boxOf(bar);

    return [
      {
        bounds: bounds(pinnedBox),
        coversRows: [...pinnedRows].flatMap(([id, row]) =>
          coversRow(bar, row, pinnedBox) && surfaceOf(row) === surface ? [id] : [],
        ),
        group: null,
        id: `pinned.${index}`,
        ink: null,
        name: name(bar),
        part: "pinned",
        piece: "page",
        row: null,
      },
    ];
  });

  function pagePart(
    element: Element,
    part: "text" | "control" | "cut",
    index: number,
  ): CaptureElement {
    return {
      bounds: bounds(boxOf(element)),
      group: null,
      id: `${part}.${index}`,
      ink: null,
      name: name(element),
      part,
      piece: "page",
      row: null,
      surface: surfaceOf(element),
    };
  }

  /**
   * The rows a text can draw in: lines past a `line-clamp` or another hidden overflow are laid out
   * but never seen, so they aren't read.
   */
  function clipBand(element: Element): { bottom: number; top: number } {
    const { pixels } = globalThis.zoonkPage;
    const band = { bottom: Number.POSITIVE_INFINITY, top: Number.NEGATIVE_INFINITY };

    for (
      let clip: Element | null = element;
      clip && !clip.matches("body,html");
      clip = clip.parentElement
    ) {
      const style = getComputedStyle(clip);

      if (["hidden", "clip"].includes(style.overflowY) && !escapesClip(element, clip)) {
        const box = clip.getBoundingClientRect();
        band.top = Math.max(band.top, box.top + pixels(style.borderTopWidth));
        band.bottom = Math.min(band.bottom, box.bottom - pixels(style.borderBottomWidth));
      }
    }

    return band;
  }

  /**
   * Character ranges preserve the browser's actual line breaks, including breaks inside a text node.
   * `loneWordRoom` is false when a last line of one word is too wide to share a line with the word
   * before it, so no wrap could avoid it (a long German or Turkish word on a phone).
   * `lastLineShare` is the last line's width over the widest line's.
   */
  function readLines(element: Element): {
    lastLineShare?: number;
    letters: Rect | null;
    lineTexts: string[];
    loneWordRoom?: boolean;
  } {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

    const lines: {
      top: number;
      height: number;
      left: number;
      right: number;
      text: string;
      wordLeft: number;
      /** Its letters' extent, whichever way the line runs: right to left, its first letter is its rightmost. */
      inkLeft: number;
      inkRight: number;
    }[] = [];

    let spaceWidth = 0;

    function readNode(node: Node) {
      if (
        !(node instanceof Text) ||
        !node.parentElement ||
        !present(node.parentElement) ||
        textRoot(node.parentElement) !== element ||
        node.parentElement.closest("kbd")
      ) {
        return;
      }

      const range = document.createRange();

      for (let index = 0; index < node.length; index += 1) {
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = [...range.getClientRects()].find((box) => box.width > 0 && box.height > 0);

        const char = node.data[index] ?? "";

        if (rect && /\s/u.test(char)) {
          spaceWidth = Math.max(spaceWidth, rect.width);
        }

        if (rect) {
          const line = lines.find(
            (candidate) =>
              ((rect.top + rect.bottom) / 2 >= candidate.top &&
                (rect.top + rect.bottom) / 2 < candidate.top + candidate.height) ||
              (candidate.top + candidate.height / 2 >= rect.top &&
                candidate.top + candidate.height / 2 < rect.bottom),
          );

          if (line) {
            const gap = rect.left > line.right + 1;
            const after = gap || /\s/u.test(line.text.at(-1) ?? "");

            if (after && !/\s/u.test(char)) {
              line.wordLeft = rect.left;
            }

            line.text += `${gap ? " " : ""}${char}`;
            line.right = rect.right;
            line.inkLeft = Math.min(line.inkLeft, rect.left);
            line.inkRight = Math.max(line.inkRight, rect.right);
          } else {
            lines.push({
              height: rect.height,
              inkLeft: rect.left,
              inkRight: rect.right,
              left: rect.left,
              right: rect.right,
              text: char,
              top: rect.top,
              wordLeft: rect.left,
            });
          }
        }
      }
    }

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      readNode(node);
    }

    const band = clipBand(element);

    const sorted = lines
      .toSorted((a, b) => a.top - b.top)
      .filter(
        (line) =>
          line.text.trim() &&
          line.top + line.height / 2 >= band.top &&
          line.top + line.height / 2 <= band.bottom,
      );

    const last = sorted.at(-1);
    const before = sorted.findLast((line) => line !== last);
    const style = getComputedStyle(element);

    const width =
      element.getBoundingClientRect().width -
      globalThis.zoonkPage.pixels(style.paddingLeft) -
      globalThis.zoonkPage.pixels(style.paddingRight);

    const widest = Math.max(...sorted.map((line) => line.right - line.left));

    return {
      letters: union(
        sorted.map((line) => ({
          bottom: line.top + line.height,
          left: line.inkLeft,
          right: line.inkRight,
          top: line.top,
        })),
      ),
      lineTexts: sorted.map((line) => line.text.trim()),
      ...(before && last
        ? {
            lastLineShare: widest > 0 ? (last.right - last.left) / widest : 1,
            loneWordRoom:
              before.right - before.wordLeft + spaceWidth + (last.right - last.left) <= width + 1,
          }
        : {}),
    };
  }

  function alignOf(element: Element): CaptureElement["align"] {
    const { direction, textAlign } = getComputedStyle(element);

    if (textAlign === "center" || textAlign === "-webkit-center") {
      return "center";
    }

    if (textAlign === "justify") {
      return "justify";
    }

    return textAlign === "end" || textAlign === (direction === "rtl" ? "left" : "right")
      ? "end"
      : "start";
  }

  function textRole(flow: Element): CaptureElement["textRole"] {
    if (
      flow.closest(
        "[data-slot=answer-option],[data-slot=match-entry],[data-slot=list-row-description],[data-slot=tab-title][data-custom=true]",
      )
    ) {
      return undefined;
    }

    const element =
      flow.closest(
        "h1,h2,h3,h4,h5,h6,p,label,[data-slot=list-row-description],button,[role=button],[data-slot=button],[data-slot$=title],[data-slot*=facts]",
      ) ?? flow;

    if (element.matches("h1,h2,h3,h4,h5,h6,[data-slot$=title]")) {
      return "title";
    }

    if (
      element.matches("button,[role=button],[data-slot=button]") ||
      flow.closest('a[class~="group/button"]')
    ) {
      return "button";
    }

    if (element.matches("label,[data-slot=list-row-title]")) {
      return "label";
    }

    if (
      element.matches("[data-slot*=facts],[data-slot=task-meta]") ||
      /\s·\s/u.test(element.textContent ?? "")
    ) {
      return "facts";
    }

    return undefined;
  }

  function textRoot(parent: Element): Element {
    const semantic = parent.closest(
      "h1,h2,h3,h4,h5,h6,p,label,td,th,[data-slot=list-row-description],button,[role=button],[data-slot=button],[data-slot$=title],[data-slot*=facts]",
    );

    let root = parent;

    while (root !== semantic && root.parentElement && !root.parentElement.matches("body,html")) {
      const style = getComputedStyle(root);
      const container = getComputedStyle(root.parentElement);

      if (
        ["flex", "inline-flex", "grid", "inline-grid"].includes(container.display) ||
        ["block", "flex", "grid", "flow-root"].includes(style.display)
      ) {
        return root;
      }

      root = root.parentElement;
    }

    return semantic ?? root;
  }

  function readPageTexts(): CaptureElement[] {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const roots = new Set<Element>();

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;

      if (
        node.textContent?.trim() &&
        parent &&
        present(parent) &&
        !parent.closest("script,style,svg,kbd")
      ) {
        roots.add(textRoot(parent));
      }
    }

    return [...roots].map((element, index) => {
      const { letters, ...lines } = readLines(element);

      return {
        ...pagePart(element, "text", index),
        ...lines,
        ...textColumn(element, letters),
        align: alignOf(element),
        text: element.textContent?.trim() ?? "",
        ...(textRole(element) ? { textRole: textRole(element) } : {}),
        // A screen names its stage by its own slot (Up next's `next-stop`), so it's found by its title.
        // A public page's headline, and the line under one that's centered, are a poster's words.
        ...(element.closest(
          "[data-align=center]:has([data-slot=stage-title]),[data-slot=headline],[data-slot=poster-words]",
        )
          ? { stage: true as const }
          : {}),
      };
    });
  }

  /**
   * A public page (the landing, pricing, the catalog's marketing pages) lays each band out in a
   * container of its own: the closest one with a measure and even side padding is its column.
   */
  function publicColumn(element: Element): Element | null {
    const page = element.closest("[data-slot=public-page]");
    const { pixels } = globalThis.zoonkPage;

    for (let box = element.parentElement; box && page?.contains(box); box = box.parentElement) {
      const style = getComputedStyle(box);
      const side = pixels(style.paddingLeft);

      if (style.maxWidth !== "none" && side > 0 && side === pixels(style.paddingRight)) {
        return box;
      }
    }

    return null;
  }

  /**
   * A page text's column and the letters it shows, which `textColumnLeads` keeps inside it. A text
   * in no column (a dialog, a pinned bar) isn't judged, nor what a box or a sideways strip clips.
   */
  function textColumn(
    element: Element,
    letters: Rect | null,
  ): Partial<Pick<CaptureElement, "column" | "ink">> {
    if (!letters || element.closest("[data-slot=bottom-bar]")) {
      return {};
    }

    // A public page's band is the outermost column; a grid's cell or a card inside it still lays out its own.
    const band = element.closest(columns) ? undefined : (publicColumn(element) ?? undefined);
    const column = band || element.closest(columns) ? columnOf(element, band) : null;

    if (!column) {
      return {};
    }

    const edges = edgesOf(column, element);
    const area = unfaded(element, shownArea(element), edges);
    const left = Math.max(letters.left, area.left);
    const right = Math.min(letters.right, area.right);

    if (right <= left) {
      return {};
    }

    return {
      column: [edges.left + scrollX, edges.right + scrollX],
      ink: bounds({ ...letters, left, right }),
    };
  }

  function readPageControls(): CaptureElement[] {
    const composite = "[data-slot=input-group],[data-slot=command-search-field]";
    const selectors = `button,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,[role=button],[data-slot=button],${composite}`;

    const ownSize =
      "[role=checkbox],[role=radio],[role=switch],[data-slot=composer-send],[data-slot=checkbox],[data-slot=radio-group-item],[data-slot=switch],[data-slot=piano-key],:has(> [data-slot=avatar]:only-child)";

    const parents = new Map<Element | null, string>();

    return [...document.querySelectorAll(selectors)]
      .filter(
        (element) =>
          present(element) &&
          !element.matches(ownSize) &&
          !element.parentElement?.closest(
            `button,[role=button],[data-slot=button],${composite},[data-slot=input-group-addon]`,
          ),
      )
      .map((element, index) => {
        let parent = element.parentElement;

        while (parent && getComputedStyle(parent).display === "contents") {
          parent = parent.parentElement;
        }

        if (!parents.has(parent)) {
          parents.set(parent, `controls.${parents.size}`);
        }

        return { ...pagePart(element, "control", index), controlParent: parents.get(parent) };
      });
  }

  /**
   * A declared clamp and a scrollable ancestor give content a deliberate way to continue, and an
   * instrument set's strip moves by itself as the learner plays.
   */
  function allowsOverflow(element: Element): boolean {
    if (
      element.matches("[data-slot=learn-bottom-navigation] a > span") &&
      !element.matches("[data-slot=tab-title][data-custom=true]")
    ) {
      return false;
    }

    const style = getComputedStyle(element);

    return (
      element.matches(
        "input,textarea,select,[data-slot=horizontal-scroll],[data-slot=sideways-scroll],[data-slot=play-track]",
      ) ||
      [style.overflowX, style.overflowY].some((overflow) =>
        ["auto", "scroll"].includes(overflow),
      ) ||
      style.textOverflow === "ellipsis" ||
      Number(style.webkitLineClamp) > 0 ||
      isClosedFold(element)
    );
  }

  /** A text folded on purpose, with the button that opens the rest. */
  function isClosedFold(element: Element): boolean {
    const buttons = element.id
      ? document.querySelectorAll(`[aria-controls="${CSS.escape(element.id)}"]`)
      : [];

    return [...buttons].some(
      (button) => button.getAttribute("aria-expanded") === "false" && present(button),
    );
  }

  function readUnsignedScrollers(): CaptureElement[] {
    return [...document.querySelectorAll("body *")].flatMap((element, index) => {
      if (
        !(element instanceof HTMLElement) ||
        !present(element) ||
        element.closest(
          "svg,[data-slot=horizontal-scroll],[data-slot=sideways-scroll],[data-slot=poster-rail],[data-slot=contribution-calendar-viewport]",
        )
      ) {
        return [];
      }

      const style = getComputedStyle(element);
      const overflow = style.overflowX;
      const across = element.scrollWidth - element.clientWidth;

      const fades = style.maskImage !== "" && style.maskImage !== "none";

      if (!["auto", "scroll"].includes(overflow) || across <= 1 || fades) {
        return [];
      }

      return [
        {
          ...pagePart(element, "cut", index),
          id: `unsigned-scroll.${index}`,
          overflow: [across, 0] as [number, number],
          reason: "horizontal scroll has no kit scroll sign",
          text: name(element),
        },
      ];
    });
  }

  /** An ancestor between fixed content and its containing block does not clip it (https://www.w3.org/TR/CSS22/visufx.html#overflow-clipping). */
  function containsFixed(element: Element) {
    const style = getComputedStyle(element);

    const transforms = [
      style.transform,
      style.translate,
      style.rotate,
      style.scale,
      style.perspective,
      style.filter,
      style.backdropFilter,
    ];

    return (
      transforms.some((value) => value && value !== "none") ||
      /(?:^|\s)(?:layout|paint|strict|content)(?:\s|$)/u.test(style.contain) ||
      /(?:^|,|\s)(?:transform|translate|rotate|scale|perspective|filter|backdrop-filter|contain)(?:,|\s|$)/u.test(
        style.willChange,
      ) ||
      style.contentVisibility === "auto"
    );
  }

  function escapesClip(child: Element, clip: Element): boolean {
    for (let node: Element | null = child; node && node !== clip; node = node.parentElement) {
      const position = getComputedStyle(node).position;

      if (["absolute", "fixed"].includes(position)) {
        const ancestors: Element[] = [];

        for (let parent = node.parentElement; parent; parent = parent.parentElement) {
          ancestors.push(parent);
        }

        const container = ancestors.find((parent) => {
          const placed = getComputedStyle(parent).position;

          return (
            containsFixed(parent) ||
            (position === "absolute" && placed !== "" && placed !== "static")
          );
        });

        if (!container || (container !== clip && !clip.contains(container))) {
          return true;
        }
      }
    }

    return false;
  }

  function directTextRects(element: Element) {
    return [...element.childNodes]
      .filter((node) => node instanceof Text && node.data.trim())
      .flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()];
      });
  }

  function deliberateClip(child: Element, clip: Element) {
    const style = getComputedStyle(child);
    const box = child.getBoundingClientRect();
    const outer = clip.getBoundingClientRect();

    // A poster's pictures, rings and phones run off its edge on purpose; its words and controls still count.
    if (
      child.closest("[data-slot=scene]") &&
      (child.matches("img, [data-device]") ||
        (child.matches("div") && child.childNodes.length === 0))
    ) {
      return true;
    }

    // A picture that fills its frame past every edge is cropped to it, as `object-fit: cover` crops.
    if (
      child.matches("img") &&
      box.left <= outer.left &&
      box.right >= outer.right &&
      box.top <= outer.top &&
      box.bottom >= outer.bottom
    ) {
      return true;
    }

    // FactSegments hangs only the separator before a fact, never the fact's words.
    if (style.position === "absolute" && child.textContent?.trim() === "·") {
      return box.right <= outer.left && box.top >= outer.top && box.bottom <= outer.bottom;
    }

    const parent = getComputedStyle(clip);

    if (
      child.parentElement !== clip ||
      parent.display !== "flex" ||
      parent.flexWrap !== "wrap" ||
      box.top < outer.bottom
    ) {
      return false;
    }

    return (
      // The side menu's search box drops its key where longer words leave no room for it.
      child.matches("[data-slot=shortcut-kbd]") ||
      (child.matches("span[aria-hidden=true]") && clip.matches("[data-slot=verdict-save]")) ||
      (style.height === "0px" && box.height === 0 && /^\s*·\s+\S/u.test(child.textContent ?? ""))
    );
  }

  function readCuts(): CaptureElement[] {
    return [...document.querySelectorAll("body *")].flatMap((element, index) => {
      if (!present(element) || allowsOverflow(element)) {
        return [];
      }

      const style = getComputedStyle(element);
      const across = ["hidden", "clip"].includes(style.overflowX);
      const down = ["hidden", "clip"].includes(style.overflowY);

      if (!across && !down) {
        return [];
      }

      const clipped = [...element.children].flatMap((child) => {
        const ink = inkOf(
          child,
          (descendant) =>
            !descendant.closest("svg") &&
            !descendant.matches("[data-slot=route-mark][aria-hidden=true]") &&
            !escapesClip(descendant, element) &&
            !deliberateClip(descendant, element) &&
            (descendant.matches("input,textarea,select") || !allowsOverflow(descendant)),
        );

        return ink ? [ink] : [];
      });

      const ownText = directTextRects(element);

      const ink = union([...clipped, ...ownText]);

      if (!ink) {
        return [];
      }

      const box = element.getBoundingClientRect();
      const x = across ? Math.max(0, box.left - ink.left, ink.right - box.right) : 0;
      const y = down ? Math.max(0, box.top - ink.top, ink.bottom - box.bottom) : 0;

      if (Math.max(x, y) <= 1) {
        return [];
      }

      return [
        {
          ...pagePart(element, "cut", index),
          overflow: [x, y] as [number, number],
          text: name(element),
        },
      ];
    });
  }

  /** Where a box can show: its own room cut by every ancestor that clips it. */
  function visibleRoom(element: Element) {
    const room = { bottom: Infinity, left: -Infinity, right: Infinity, top: -Infinity };

    for (let clip = element.parentElement; clip; clip = clip.parentElement) {
      const style = getComputedStyle(clip);
      const box = clip.getBoundingClientRect();

      if (style.overflowX !== "visible") {
        room.left = Math.max(room.left, box.left);
        room.right = Math.min(room.right, box.right);
      }

      // The root's own overflow is the page's scroll, not a clip.
      if (style.overflowY !== "visible" && !clip.matches("html,body")) {
        room.top = Math.max(room.top, box.top);
        room.bottom = Math.min(room.bottom, box.bottom);
      }
    }

    return room;
  }

  /** A tilted piece of a scene as the box it was before its tilt, so its empty corners don't count. */
  function readPiece(piece: HTMLElement) {
    const box = piece.getBoundingClientRect();

    const turned = /^matrix\((?<cos>[^,]+),(?<sin>[^,]+),/u.exec(getComputedStyle(piece).transform);

    // oxlint-disable-next-line no-magic-numbers -- A cut-out figure's corners are empty.
    const drawn = piece.matches("img") ? 0.64 : 1;

    return {
      cos: Number(turned?.groups?.cos ?? 1),
      halfHeight: ((piece.offsetHeight || box.height) * drawn) / 2,
      halfWidth: ((piece.offsetWidth || box.width) * drawn) / 2,
      middle: [box.left + box.width / 2, box.top + box.height / 2] as const,
      piece,
      room: visibleRoom(piece),
      sin: Number(turned?.groups?.sin ?? 0),
    };
  }

  /** How far a line runs under a piece, sampled along its middle. */
  function coveredWidth(line: DOMRect, { cos, halfHeight, halfWidth, middle, room, sin }: Piece) {
    const step = 4;
    const y = line.top + line.height / 2;
    let covered = 0;

    if (y < room.top || y > room.bottom) {
      return 0;
    }

    for (let x = line.left; x <= line.right; x += step) {
      const [across, down] = [x - middle[0], y - middle[1]];

      if (
        x >= room.left &&
        x <= room.right &&
        Math.abs(across * cos + down * sin) < halfWidth &&
        Math.abs(down * cos - across * sin) < halfHeight
      ) {
        covered += step;
      }
    }

    return covered;
  }

  type Piece = ReturnType<typeof readPiece>;

  /**
   * Words under a poster scene's picture: a longer language's lines run where English had room. A
   * scene's empty box is a ring drawn around the words.
   */
  function readCovered(): CaptureElement[] {
    const drawn = [...document.querySelectorAll<HTMLElement>("[data-slot=scene] > *")]
      .filter((piece) => shown(piece) && (piece.matches("img") || piece.childNodes.length > 0))
      .map((piece) => readPiece(piece));

    if (drawn.length === 0) {
      return [];
    }

    return [...document.querySelectorAll("body *")].flatMap((element, index) => {
      const lines = directTextRects(element);

      if (
        lines.length === 0 ||
        !present(element) ||
        element.closest("[data-slot=scene],.sr-only")
      ) {
        return [];
      }

      const covered = Math.max(
        ...lines.flatMap((line) => drawn.map((piece) => coveredWidth(line, piece))),
      );

      return covered > 0
        ? [
            {
              ...pagePart(element, "cut", index),
              id: `covered.${index}`,
              overflow: [covered, 0] as [number, number],
              reason: "a picture lies over the words",
              text: name(element),
            },
          ]
        : [];
    });
  }

  const all = [
    ...elements,
    ...actions,
    ...anchored,
    ...pinned,
    ...readBleeds(),
    ...readPageTexts(),
    ...readPageControls(),
    ...readCuts(),
    ...readCovered(),
    ...readUnsignedScrollers(),
  ];

  return {
    activeSurface: top === null ? "not measured" : activeSurface,
    elements: all,
    ...(document.querySelector("[data-slot=public-page]") ? { publicPage: true } : {}),
  };
}

/** The UI's locale is the path's first segment where it names one (`/pt/plan`). */
function localeOf(path: string) {
  return LOCALE_PREFIX.exec(path)?.groups?.locale ?? "en";
}

/** The design site (`/design/*` in the playground) shows pieces as specimens: its own surface. */
const DESIGN_SITE = /^\/design(?:[/?#]|$)/u;

/** A load's capture, in the shape every platform writes. */
export function webCapture({
  app,
  page,
  path,
  scheme,
  textScale = 1,
  viewport,
}: {
  /** The app that served it, which with the path says what kind of page it is. */
  app: string;
  page: AlignmentPage;
  path: string;
  scheme: Scheme;
  textScale?: number;
  viewport: ViewportName;
}): Capture {
  const size = VIEWPORTS[viewport];
  const specimen = app === "playground" && DESIGN_SITE.test(path);

  const marketing =
    !specimen && ((app === "schools" && page.publicPage) || pageKind(app, path) === "marketing");

  return {
    ...page,
    ...(specimen ? { specimen } : {}),
    ...(marketing ? { marketing } : {}),
    ...(page.publicPage || (marketing && app !== "main") ? { publicPage: true } : {}),
    configuration: {
      height: size.viewport?.height ?? 0,
      locale: localeOf(path),
      pointer: size.hasTouch ? "touch" : "keys",
      scheme,
      size: viewport,
      textScale,
      width: size.viewport?.width ?? 0,
    },
    measuredRules: [...PAGE_RULES],
    platform: "web",
    scale: size.deviceScaleFactor ?? 1,
    scenario: null,
    screen: path,
    unit: "px",
    version: 2,
  };
}
