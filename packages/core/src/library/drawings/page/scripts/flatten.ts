import { type Point, outlineOf } from "./svg-path";

/**
 * Turns a picture written as markup into the few things any app can draw by itself: boxes, lines,
 * words and pictures, each with its place in pixels. The browser lays it out here, once. Runs in the
 * page, for one color scheme at a time.
 *
 * What makes a shape the same one in two pictures is its id. Inside an element with an `id`, it's
 * that id and where the shape sits in it, so it moves with it. Anywhere else, it's what the shape
 * looks like, so what didn't change stays still and what did fades over.
 */
type Stroke = {
  cap?: string | undefined;
  dash?: number[] | undefined;
  fill?: string | undefined;
  join?: string | undefined;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
};

type Area = { height: number; width: number; x: number; y: number };

export type FlatShape = {
  clip?: Area & { round?: number | undefined };
  detail?: true | undefined;
  id: string;
  opacity?: number | undefined;
  pivot?: { x: number; y: number } | undefined;
  turn?: number | undefined;
} & (
  | (Area & Stroke & { corners?: number[] | undefined; kind: "box"; round?: number | undefined })
  | (Area & { gray?: true | undefined; icon: string; kind: "image" })
  | (Stroke & { kind: "path"; outline: string })
  | {
      anchor?: string | undefined;
      color: string;
      font?: string | undefined;
      halo?: { color: string; width: number } | undefined;
      kind: "text";
      size: number;
      text: string;
      underline?: true | undefined;
      weight: number;
      width: number;
      x: number;
      y: number;
    }
);

type Unplaced = FlatShape extends infer Shape
  ? Shape extends unknown
    ? Omit<Shape, "id">
    : never
  : never;

export type FlatPicture = {
  height: number;
  problems: string[];
  shapes: FlatShape[];
  spots: Record<string, Area & { round: number }>;
};

const SVG = "http://www.w3.org/2000/svg";
const SKIPPED = new Set(["clipPath", "defs", "mask", "title"]);

const r2 = (value: number) => Math.round(value * 100) / 100;

/** Leaves out what isn't there, so a shape holds only what it has. */
function having<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, one]) => one !== undefined)) as T;
}

function colorReader() {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const known = new Map<string, string | undefined>();

  /** Any CSS color as `#rrggbbaa`, or nothing when it can't be seen. */
  return (css: string, by = 1): string | undefined => {
    const key = `${css} ${by}`;

    if (!pen || !css || css === "none" || css === "transparent") {
      return undefined;
    }

    if (!known.has(key)) {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = "#000";
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [red = 0, green = 0, blue = 0, alpha = 0] = pen.getImageData(0, 0, 1, 1).data;
      const solid = Math.round(alpha * by);

      known.set(
        key,
        solid === 0
          ? undefined
          : `#${[red, green, blue, solid].map((one) => one.toString(16).padStart(2, "0")).join("")}`,
      );
    }

    return known.get(key);
  };
}

const colorOf = colorReader();
const ruler = document.createElement("canvas").getContext("2d");

function fontMetrics(style: CSSStyleDeclaration, text = "Mg"): TextMetrics | null {
  if (!ruler) {
    return null;
  }

  ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return ruler.measureText(text);
}

function fontOf(style: CSSStyleDeclaration): "mono" | "serif" | undefined {
  const [first = ""] = style.fontFamily.split(",");

  if (/mono/iu.test(first)) {
    return "mono";
  }

  return /serif|georgia/iu.test(first) && !/sans/iu.test(first) ? "serif" : undefined;
}

function upTo(element: Element, box: Element): Element[] {
  const all: Element[] = [];

  for (let at: Element | null = element; at && at !== box; at = at.parentElement) {
    all.push(at);
  }

  return all;
}

function shapeId(element: Element, box: Element, part: string, looks: string): string {
  const above = upTo(element, box);
  const owner = above.findIndex((one) => one.id);

  if (owner === -1) {
    return `~${looks}`;
  }

  const way = above.slice(0, owner).map((one) => {
    const alike = [...(one.parentElement?.children ?? [])].filter(
      (other) => other.tagName === one.tagName,
    );
    return `${one.tagName.toLowerCase()}${alike.indexOf(one)}`;
  });

  return `${above[owner]?.id ?? ""}/${way.toReversed().join("/")}${part}`;
}

function opacityOf(element: Element, box: Element): number | undefined {
  const all = upTo(element, box).reduce(
    (sum, one) => sum * Number(getComputedStyle(one).opacity),
    1,
  );
  return all < 0.995 ? r2(all) : undefined;
}

/** How much an element is turned, by itself or by what it's in, in degrees. */
function turnOf(element: Element, box: Element): number | undefined {
  const all = upTo(element, box).reduce((sum, one) => {
    const { rotate, transform } = getComputedStyle(one);
    const matrix = transform === "none" ? null : new DOMMatrix(transform);

    return (
      sum +
      (matrix ? (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI : 0) +
      (rotate === "none" ? 0 : Number.parseFloat(rotate))
    );
  }, 0);

  return r2(all) || undefined;
}

const DASHES: Partial<Record<string, (width: number) => number[]>> = {
  dashed: (width) => [r2(width * 2.4), r2(width * 2)],
  dotted: (width) => [r2(width), r2(width * 1.4)],
};

type Side = { color: string | undefined; style: string; width: number };

function readBorder(style: CSSStyleDeclaration): [Side, Side, Side, Side] {
  const side = (name: "bottom" | "left" | "right" | "top"): Side => {
    const line = style.getPropertyValue(`border-${name}-style`);

    return {
      color: colorOf(style.getPropertyValue(`border-${name}-color`)),
      style: line,
      width:
        line === "none" ? 0 : Number.parseFloat(style.getPropertyValue(`border-${name}-width`)),
    };
  };

  return [side("top"), side("right"), side("bottom"), side("left")];
}

type Placed = { element: Element; part: string; shape: Unplaced };

function flattenPicture(box: HTMLElement): FlatPicture {
  const frame = box.getBoundingClientRect();
  const placed: Placed[] = [];
  const problems: string[] = [];
  const tagOf = (element: Element) => `<${element.tagName.toLowerCase()}>`;

  const add = (element: Element, part: string, shape: Unplaced) => {
    placed.push({ element, part, shape });
  };

  /** What cuts this element off: a box above it that hides what leaves it. */
  const clipOf = (element: Element): FlatShape["clip"] => {
    const cut = upTo(element, box)
      .slice(1)
      .find((one) => {
        const { overflowX, overflowY } = getComputedStyle(one);
        return one.tagName !== "svg" && /hidden|clip/u.test(overflowX + overflowY);
      });

    if (!cut) {
      return undefined;
    }

    const rect = cut.getBoundingClientRect();
    const round = r2(Number.parseFloat(getComputedStyle(cut).borderTopLeftRadius) || 0);

    return having({
      height: r2(rect.height),
      round: round || undefined,
      width: r2(rect.width),
      x: r2(rect.left - frame.left),
      y: r2(rect.top - frame.top),
    });
  };

  /** Its own box before it was turned, by its middle. */
  const areaOf = (element: HTMLElement, isTurned: boolean): Area => {
    const rect = element.getBoundingClientRect();
    const [width, height] = isTurned
      ? [element.offsetWidth, element.offsetHeight]
      : [rect.width, rect.height];

    return {
      height,
      width,
      x: rect.left + rect.width / 2 - width / 2 - frame.left,
      y: rect.top + rect.height / 2 - height / 2 - frame.top,
    };
  };

  const addBorders = (element: Element, area: Area, sides: readonly Side[], base: object) => {
    const [top, right, bottom, left] = sides;
    const { height, width, x, y } = area;

    const lines: [string, Side | undefined, Point, Point][] = [
      [":top", top, [x, y + (top?.width ?? 0) / 2], [x + width, y + (top?.width ?? 0) / 2]],
      [
        ":right",
        right,
        [x + width - (right?.width ?? 0) / 2, y],
        [x + width - (right?.width ?? 0) / 2, y + height],
      ],
      [
        ":bottom",
        bottom,
        [x, y + height - (bottom?.width ?? 0) / 2],
        [x + width, y + height - (bottom?.width ?? 0) / 2],
      ],
      [":left", left, [x + (left?.width ?? 0) / 2, y], [x + (left?.width ?? 0) / 2, y + height]],
    ];

    for (const [part, side, from, to] of lines) {
      if (side?.color && side.width > 0) {
        add(element, part, {
          ...base,
          ...having({ dash: DASHES[side.style]?.(side.width) }),
          outline: `M${from.map(r2).join(" ")}L${to.map(r2).join(" ")}`,
          kind: "path",
          stroke: side.color,
          strokeWidth: r2(side.width),
        });
      }
    }
  };

  const addHtml = (element: HTMLElement, style: CSSStyleDeclaration) => {
    const turn = turnOf(element, box);
    const area = areaOf(element, turn !== undefined);
    const { height, width, x, y } = area;

    if (width <= 0 || height <= 0) {
      return;
    }

    const base = having({ clip: clipOf(element), opacity: opacityOf(element, box), turn });

    if (element.dataset.icon !== undefined) {
      add(element, ":img", {
        ...base,
        ...having({ gray: isGray(style) }),
        height: r2(height),
        icon: element.dataset.icon,
        kind: "image",
        width: r2(width),
        x: r2(x),
        y: r2(y),
      });

      return;
    }

    if (style.backgroundImage !== "none") {
      problems.push(`${tagOf(element)} has a gradient or a background picture: use flat colors`);
    }

    const fill = colorOf(style.backgroundColor);
    const sides = readBorder(style);
    const [first] = sides;

    const isEven = sides.every(
      (one) => one.width === first.width && one.style === first.style && one.color === first.color,
    );

    const stroke = isEven && first.width > 0 ? first.color : undefined;

    if (fill || stroke) {
      const inset = isEven ? first.width / 2 : 0;

      const corners = [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
      ].map((one) =>
        r2(Math.max(0, Math.min(Number.parseFloat(one) || 0, width / 2, height / 2) - inset)),
      );

      const isRegular = corners.every((one) => one === corners[0]);

      add(element, ":box", {
        ...base,
        ...having({
          corners: isRegular ? undefined : corners,
          dash: stroke ? DASHES[first.style]?.(first.width) : undefined,
          fill,
          round: (isRegular && corners[0]) || undefined,
          stroke,
          strokeWidth: stroke ? r2(first.width) : undefined,
        }),
        height: r2(height - inset * 2),
        kind: "box",
        width: r2(width - inset * 2),
        x: r2(x + inset),
        y: r2(y + inset),
      });
    }

    if (!isEven) {
      addBorders(element, area, sides, base);
    }
  };

  const addWords = (node: Text, parent: HTMLElement, order: number) => {
    const style = getComputedStyle(parent);
    const color = colorOf(style.color);
    const metrics = fontMetrics(style);

    if (!color || !metrics) {
      return;
    }

    const turn = turnOf(parent, box);
    const size = Number.parseFloat(style.fontSize);
    const lines = brokenLines(node, parent, turn ?? 0);

    if (
      lines.some(
        (line, index) =>
          /\p{L}$/u.test(lines[index - 1]?.text ?? "") &&
          /^\p{L}/u.test(line.text) &&
          !isUnspaced(line.text),
      )
    ) {
      problems.push(`the words “${node.data.trim().slice(0, 40)}” break in the middle of a word`);
    }

    for (const [index, line] of lines.entries()) {
      const said = line.text.replaceAll(/\s+/gu, " ").trim();

      if (!said) {
        continue;
      }

      const rect = parent.getBoundingClientRect();
      const middle = {
        x: rect.left + rect.width / 2 - frame.left,
        y: rect.top + rect.height / 2 - frame.top,
      };

      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = metrics;
      const lineHeight = Number.parseFloat(style.lineHeight) || size * 1.25;

      // Turned words are placed as if they weren't, around their box's middle.
      const at = turn
        ? {
            x: middle.x - (fontMetrics(style, said)?.width ?? 0) / 2,
            y: middle.y + (up - down) / 2 + (index - (lines.length - 1) / 2) * lineHeight,
          }
        : { x: line.left - frame.left, y: line.top - frame.top + up };

      add(parent, `:words${order}-${index}`, {
        ...having({
          clip: clipOf(parent),
          font: fontOf(style),
          opacity: opacityOf(parent, box),
          pivot: turn ? { x: r2(middle.x), y: r2(middle.y) } : undefined,
          turn,
          underline: isUnderlined(style),
        }),
        color,
        kind: "text",
        size: r2(size),
        text: style.textTransform === "uppercase" ? said.toLocaleUpperCase() : said,
        weight: Number(style.fontWeight),
        width: r2(line.right - line.left),
        x: r2(at.x),
        y: r2(at.y),
      });
    }
  };

  const addSvg = (element: SVGGraphicsElement, style: CSSStyleDeclaration) => {
    const matrix = element.getScreenCTM();

    if (!matrix) {
      return;
    }

    const at = (x: number, y: number): Point => {
      const point = new DOMPoint(x, y).matrixTransform(matrix);
      return [r2(point.x - frame.left), r2(point.y - frame.top)];
    };

    const scale = Math.hypot(matrix.a, matrix.b);
    const turn = r2((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI) || undefined;
    const base = having({ opacity: opacityOf(element, box) });

    if (element instanceof SVGImageElement) {
      const width = element.width.baseVal.value;
      const height = element.height.baseVal.value;
      const [cx, cy] = at(
        element.x.baseVal.value + width / 2,
        element.y.baseVal.value + height / 2,
      );

      add(element, ":img", {
        ...base,
        ...having({ gray: isGray(style), turn }),
        height: r2(height * scale),
        icon: element.dataset.icon ?? "",
        kind: "image",
        width: r2(width * scale),
        x: r2(cx - (width * scale) / 2),
        y: r2(cy - (height * scale) / 2),
      });

      return;
    }

    if (element instanceof SVGTextElement) {
      addSvgText({ add, at, base, element, scale, turn });
      return;
    }

    const fill = colorOf(style.fill, Number(style.fillOpacity));
    const strokeWidth = Number.parseFloat(style.strokeWidth) * scale;
    const stroke = strokeWidth > 0 ? colorOf(style.stroke, Number(style.strokeOpacity)) : undefined;

    if (/url/u.test(style.fill + style.stroke)) {
      problems.push(`${tagOf(element)} is painted with a pattern or a gradient: use flat colors`);
    }

    if (!fill && !stroke) {
      return;
    }

    const look = {
      ...base,
      ...having({
        cap: stroke && style.strokeLinecap !== "butt" ? style.strokeLinecap : undefined,
        dash:
          stroke && style.strokeDasharray !== "none"
            ? style.strokeDasharray.split(/[ ,]+/u).map((one) => r2(Number.parseFloat(one) * scale))
            : undefined,
        fill,
        join:
          stroke && /round|bevel/u.test(style.strokeLinejoin) ? style.strokeLinejoin : undefined,
        stroke,
        strokeWidth: stroke ? r2(strokeWidth) : undefined,
      }),
    };

    const flat = flatBox(element, style, scale);

    if (flat && (turn === undefined || element instanceof SVGCircleElement)) {
      const [x, y] = at(flat.x, flat.y);
      const isCircle = element instanceof SVGCircleElement;

      if (flat.width > 0 && flat.height > 0) {
        add(element, ":box", {
          ...look,
          ...having({ round: r2(flat.round) || undefined }),
          height: r2(flat.height),
          kind: "box",
          width: r2(flat.width),
          x: r2(isCircle ? x - flat.width / 2 : x),
          y: r2(isCircle ? y - flat.height / 2 : y),
        });
      }

      return;
    }

    const outline = outlineOf(element, at);

    if (outline) {
      add(element, ":path", { ...look, kind: "path", outline });
    }
  };

  const walk = (element: Element) => {
    const style = getComputedStyle(element);

    if (style.display === "none" || style.visibility === "hidden") {
      return;
    }

    if (element.namespaceURI === SVG) {
      if (SKIPPED.has(element.tagName)) {
        return;
      }

      if (style.clipPath !== "none" && element.tagName !== "svg") {
        problems.push(`${tagOf(element)} is cut with a clip path: draw the shape itself`);
      }

      if (["g", "svg"].includes(element.tagName)) {
        [...element.children].forEach((child) => walk(child));
      } else {
        addSvg(element as SVGGraphicsElement, style);
      }

      return;
    }

    if (element !== box) {
      addHtml(element as HTMLElement, style);
    }

    let order = 0;

    for (const node of element.childNodes) {
      if (node instanceof Text) {
        addWords(node, element as HTMLElement, order);
        order += 1;
      } else if (node instanceof Element) {
        walk(node);
      }
    }
  };

  walk(box);

  return {
    height: r2(frame.height),
    problems,
    shapes: withIds(placed, box),
    spots: Object.fromEntries(
      [...box.querySelectorAll("[id]")].map((one) => {
        const rect = one.getBoundingClientRect();

        return [
          one.id,
          {
            height: r2(rect.height),
            round: r2(Number.parseFloat(getComputedStyle(one).borderTopLeftRadius) || 0),
            width: r2(rect.width),
            x: r2(rect.left - frame.left),
            y: r2(rect.top - frame.top),
          },
        ];
      }),
    ),
  };
}

function withIds(placed: readonly Placed[], box: Element): FlatShape[] {
  const used = new Map<string, number>();

  return placed.map(({ element, part, shape }) => {
    const looks = JSON.stringify([
      shape.kind,
      ...["text", "icon", "outline", "width", "height", "x", "y"].map(
        (name) => (shape as Record<string, unknown>)[name],
      ),
    ]);
    const id = shapeId(element, box, part, looks);
    const times = used.get(id) ?? 0;
    used.set(id, times + 1);
    const isDetail = element.closest("[data-stamp], [data-control]") !== null;

    return {
      id: times ? `${id}#${times}` : id,
      ...shape,
      ...(isDetail && { detail: true }),
    } as FlatShape;
  });
}

function isGray(style: CSSStyleDeclaration): true | undefined {
  return /grayscale\(1/u.test(style.filter) || undefined;
}

function isUnderlined(style: CSSStyleDeclaration): true | undefined {
  return /underline/u.test(style.textDecorationLine) || undefined;
}

/** Japanese and Chinese break anywhere, since they put no space between words. */
function isUnspaced(text: string): boolean {
  return /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(text);
}

function flatBox(element: Element, style: CSSStyleDeclaration, scale: number) {
  if (element instanceof SVGCircleElement) {
    const size = element.r.baseVal.value * scale * 2;

    return {
      height: size,
      round: size / 2,
      width: size,
      x: element.cx.baseVal.value,
      y: element.cy.baseVal.value,
    };
  }

  if (!(element instanceof SVGRectElement)) {
    return null;
  }

  const width = element.width.baseVal.value * scale;
  const height = element.height.baseVal.value * scale;
  const radius = Math.max(Number.parseFloat(style.rx) || 0, Number.parseFloat(style.ry) || 0);

  return {
    height,
    round: Math.min(radius * scale, width / 2, height / 2),
    width,
    x: element.x.baseVal.value,
    y: element.y.baseVal.value,
  };
}

type Line = { down: number; left: number; right: number; text: string; top: number };

/**
 * A line at a time, as the browser broke it. Turned words are one line when they'd be one without
 * the turn: each letter of a tilted stamp sits a little lower than the last.
 */
function brokenLines(node: Text, parent: Element, turn: number): Line[] {
  const around = parent.getBoundingClientRect();
  const back = (-turn * Math.PI) / 180;
  const range = document.createRange();
  const lines: Line[] = [];

  for (let index = 0; index < node.data.length; index += 1) {
    const letter = node.data.charAt(index);
    const isSpace = /\s/u.test(letter);
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    const rect = [...range.getClientRects()].at(-1);

    if (!rect || (rect.width === 0 && isSpace)) {
      continue;
    }

    const down =
      (rect.left + rect.width / 2 - around.left - around.width / 2) * Math.sin(back) +
      (rect.top + rect.height / 2 - around.top - around.height / 2) * Math.cos(back);

    // The space beside a word of another color isn't part of either, or they'd be drawn too close.
    const [left, right] = isSpace ? [Infinity, -Infinity] : [rect.left, rect.right];
    const line = lines.at(-1);

    if (line && Math.abs(line.down - down) < 4) {
      line.text += letter;
      line.left = Math.min(line.left, left);
      line.right = Math.max(line.right, right);
    } else {
      lines.push({ down, left, right, text: letter, top: rect.top });
    }
  }

  return lines;
}

function addSvgText({
  add,
  at,
  base,
  element,
  scale,
  turn,
}: {
  add: (element: Element, part: string, shape: Unplaced) => void;
  at: (x: number, y: number) => Point;
  base: object;
  element: SVGTextElement;
  scale: number;
  turn: number | undefined;
}): void {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const count = element.getNumberOfChars();
  let first = 0;
  let order = 0;

  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement ?? element;
    const style = getComputedStyle(parent);
    const said = node.data.replaceAll(/\s+/gu, " ");
    const color = colorOf(style.fill);

    if (said.trim() && color && first < count) {
      const before = said.length - said.trimStart().length;
      const after = said.length - said.trimEnd().length;
      const start = element.getStartPositionOfChar(Math.min(count - 1, first + before));

      const end = element.getEndPositionOfChar(
        Math.max(first + before, Math.min(count, first + said.length) - 1 - after),
      );

      const [x, y] = at(start.x, start.y);
      const [right, low] = at(end.x, end.y);

      const halo =
        style.stroke !== "none" && style.paintOrder.startsWith("stroke")
          ? colorOf(style.stroke)
          : undefined;

      add(parent, `:words${order}`, {
        ...base,
        ...having({
          anchor: style.textAnchor === "start" ? undefined : style.textAnchor,
          font: fontOf(style),
          halo: halo
            ? { color: halo, width: r2(Number.parseFloat(style.strokeWidth) * scale) }
            : undefined,
          pivot: turn ? { x, y } : undefined,
          turn,
          underline: isUnderlined(style),
        }),
        color,
        kind: "text",
        size: r2(Number.parseFloat(style.fontSize) * scale),
        text: said.trim(),
        weight: Number(style.fontWeight),
        width: r2(Math.hypot(right - x, low - y)),
        x,
        y,
      });
    }

    first += said.length;
    order += 1;
  }
}

export function flattenPage(): FlatPicture[] {
  return [...document.querySelectorAll<HTMLElement>("[data-picture]")].map((box) =>
    flattenPicture(box),
  );
}

/** The middle of something in each picture, or null where it isn't. */
export function middlesOf(id: string): (Point | null)[] {
  return [...document.querySelectorAll("[data-picture]")].map((box) => {
    const rect = box.querySelector(`[id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    const frame = box.getBoundingClientRect();

    return rect
      ? [rect.left + rect.width / 2 - frame.left, rect.top + rect.height / 2 - frame.top]
      : null;
  });
}
