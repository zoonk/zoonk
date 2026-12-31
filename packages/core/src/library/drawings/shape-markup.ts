import "server-only";
import { type DrawingArea, type DrawingBook, type DrawingShape } from "./drawing-contract";

const FONTS = { mono: "Geist Mono", serif: "Georgia, serif" } as const;
const CLEAR = "transparent";

type BoxShape = Extract<DrawingShape, { kind: "box" }>;
type TextShape = Extract<DrawingShape, { kind: "text" }>;
type LineShape = Extract<DrawingShape, { stroke?: number }>;

export function escaped(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

function colorOf({ colors }: DrawingBook, index: number | undefined): string {
  const color = index === undefined ? undefined : colors[index];
  return color ? `light-dark(${color.day ?? CLEAR},${color.night ?? CLEAR})` : "none";
}

function middleOf(shape: DrawingShape): { x: number; y: number } {
  if (shape.kind === "path") {
    return { x: 0, y: 0 };
  }

  const height = shape.kind === "text" ? 0 : shape.height;
  return { x: shape.x + shape.width / 2, y: shape.y + height / 2 };
}

function turnMarkup(shape: DrawingShape): string {
  const { x, y } = shape.pivot ?? middleOf(shape);
  return shape.turn ? ` transform="rotate(${[shape.turn, x, y].join(" ")})"` : "";
}

function lineMarkup({ cap, dash, join, stroke, strokeWidth = 1 }: LineShape): string {
  return stroke === undefined
    ? ""
    : [
        ` stroke-width="${String(strokeWidth)}"`,
        dash && ` stroke-dasharray="${dash.join(" ")}"`,
        cap && ` stroke-linecap="${cap}"`,
        join && ` stroke-linejoin="${join}"`,
      ]
        .filter(Boolean)
        .join("");
}

export function areaMarkup({ height, width, x, y }: DrawingArea): string {
  return `x="${String(x)}" y="${String(y)}" width="${String(Math.max(0, width))}" height="${String(Math.max(0, height))}"`;
}

function arc(radius: number, across: number, down: number): string {
  return `a${[radius, radius, 0, 0, 1, across * radius, down * radius].join(" ")}`;
}

function boxMarkup(shape: BoxShape, look: string): string {
  const { corners, height, round = 0, width, x, y } = shape;

  if (!corners) {
    return `<rect ${areaMarkup(shape)} rx="${String(round)}" ${look}/>`;
  }

  const [topLeft = 0, topRight = 0, bottomRight = 0, bottomLeft = 0] = corners;

  const outline = [
    `M${String(x + topLeft)} ${String(y)}H${String(x + width - topRight)}${arc(topRight, 1, 1)}`,
    `V${String(y + height - bottomRight)}${arc(bottomRight, -1, 1)}`,
    `H${String(x + bottomLeft)}${arc(bottomLeft, -1, -1)}`,
    `V${String(y + topLeft)}${arc(topLeft, 1, -1)}Z`,
  ].join("");

  return `<path d="${outline}" ${look}/>`;
}

function textMarkup(shape: TextShape, book: DrawingBook): string {
  const { anchor = "start", font, halo, size, text, underline, weight, width, x, y } = shape;
  const at = { end: x + width, middle: x + width / 2, start: x }[anchor];

  const style = [
    `fill:${colorOf(book, shape.color)}`,
    font && `font-family:${FONTS[font]}`,
    halo &&
      `paint-order:stroke;stroke:${colorOf(book, halo.color)};stroke-linejoin:round;stroke-width:${String(halo.width)}`,
    underline && "text-decoration:underline",
  ].filter(Boolean);

  return `<text data-width="${String(width)}" lengthAdjust="spacingAndGlyphs" x="${String(at)}" y="${String(y)}" font-size="${String(size)}" font-weight="${String(weight)}" text-anchor="${anchor}" style="${style.join(";")}">${escaped(text)}</text>`;
}

function lookMarkup(shape: DrawingShape, book: DrawingBook): string {
  switch (shape.kind) {
    case "box":
    case "path": {
      const look = `style="fill:${colorOf(book, shape.fill)};stroke:${colorOf(book, shape.stroke)}"${lineMarkup(shape)}`;

      return shape.kind === "box" ? boxMarkup(shape, look) : `<path d="${shape.outline}" ${look}/>`;
    }

    case "image":
      return `<image data-icon="${escaped(shape.icon)}" ${areaMarkup(shape)}${shape.gray ? ' style="filter:grayscale(1)"' : ""}/>`;
    case "text":
      return textMarkup(shape, book);
    default:
      return shape satisfies never;
  }
}

/** The same cut has the same name everywhere, so many pictures can share a page. */
function clipMarkup(clip: NonNullable<DrawingShape["clip"]>): { cut: string; name: string } {
  const { height, round = 0, width, x, y } = clip;
  const name = `cut_${[x, y, width, height, round].join("_")}`;

  return {
    cut: `<clipPath id="${name}"><rect ${areaMarkup(clip)} rx="${String(round)}"/></clipPath>`,
    name,
  };
}

/** One shape of a drawing's book, as an app draws it by day and by night. */
export function shapeMarkup(shape: DrawingShape, book: DrawingBook): string {
  const { opacity = 1 } = shape;
  const drawn = `<g opacity="${String(opacity)}"${turnMarkup(shape)}>${lookMarkup(shape, book)}</g>`;

  if (!shape.clip) {
    return drawn;
  }

  const { cut, name } = clipMarkup(shape.clip);
  return `${cut}<g clip-path="url(#${name})">${drawn}</g>`;
}
