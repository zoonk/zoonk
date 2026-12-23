import { type Drawing, type DrawnShape } from "@zoonk/paper-scan/drawing";

/** Gray is what a laser printer's dots average to. */
const INK = { black: "#000", gray: "#999" };

type Look = {
  /** More SVG, drawn over the shapes in millimeters. */
  extra?: string;
  paper?: string;
  /** Without it, the drawing is as large as it prints. */
  pixelsPerMm?: number;
};

export function toSvg(drawing: Drawing, { extra = "", paper = "none", pixelsPerMm }: Look = {}) {
  const { height, shapes, width } = drawing;
  const size = (length: number) => (pixelsPerMm ? length * pixelsPerMm : `${length}mm`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size(width)}" height="${size(height)}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${paper}"/>${shapes.map((shape) => shapeToSvg(shape)).join("")}${extra}</svg>`;
}

function shapeToSvg(shape: DrawnShape) {
  const ink = INK[shape.ink];

  if (shape.kind === "fill") {
    return `<path d="${shape.path}" fill="${ink}"/>`;
  }

  if (shape.kind === "line") {
    return `<path d="${shape.path}" fill="none" stroke="${ink}" stroke-width="${shape.width}"/>`;
  }

  // Capitals are about 0.72 of a font's size in Helvetica and Arial.
  const size = shape.size / 0.72;

  return `<text x="${shape.x}" y="${shape.y + shape.size / 2}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" text-anchor="middle" fill="${ink}" transform="rotate(${shape.turn} ${shape.x} ${shape.y})">${shape.text}</text>`;
}
