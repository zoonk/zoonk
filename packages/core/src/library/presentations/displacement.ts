import { z } from "zod";
import { type shapesSchema } from "../activities/templates/shapes";

const LABEL_LENGTH = 16;
const LONG_SIDE = 130;
const CENTER_X = 95;
const CENTER_Y = 100;
const ARROW_ANGLE = 0.45;
const ARROW_LENGTH = 12;

const quote = z.string().trim().min(1).max(LABEL_LENGTH);

const displacement = z.strictObject({
  alt: z.string().trim().min(1),
  horizontal: z.strictObject({ direction: z.enum(["left", "right"]), quote }),
  vertical: z.strictObject({ direction: z.enum(["up", "down"]), quote }),
});

function magnitude(label: string, basis: string) {
  const values = label.match(/[+−-]?\d+(?:[.,]\d+)?/gu);

  if (!basis.includes(label) || values?.length !== 1) {
    return null;
  }

  return Math.abs(Number(values[0]?.replace("−", "-").replace(",", ".")));
}

export function drawDisplacement(
  value: unknown,
  basis: string,
): z.infer<typeof shapesSchema> | null {
  const vector = displacement.safeParse(value).data;

  if (!vector) {
    return null;
  }

  const { alt, horizontal, vertical } = vector;
  const width = magnitude(horizontal.quote, basis);
  const height = magnitude(vertical.quote, basis);

  if (!width || !height || horizontal.quote === vertical.quote) {
    return null;
  }

  const scale = LONG_SIDE / Math.max(width, height);
  const dx = (horizontal.direction === "right" ? 1 : -1) * width * scale;
  const dy = (vertical.direction === "up" ? -1 : 1) * height * scale;
  const startX = CENTER_X - dx / 2;
  const startY = CENTER_Y - dy / 2;
  const endX = startX + dx;
  const endY = startY + dy;
  const x = String(startX);
  const y = String(startY);
  const x2 = String(endX);
  const y2 = String(endY);
  const angle = Math.atan2(dy, dx);

  const wings = [angle - ARROW_ANGLE, angle + ARROW_ANGLE].map((direction) => ({
    kind: "line" as const,
    x: x2,
    x2: String(endX - ARROW_LENGTH * Math.cos(direction)),
    y: y2,
    y2: String(endY - ARROW_LENGTH * Math.sin(direction)),
  }));

  return {
    alt: [alt, ...[horizontal.quote, vertical.quote].filter((label) => !alt.includes(label))].join(
      ". ",
    ),
    items: [
      { kind: "line", tone: "secondary", x, x2, y, y2: y },
      { kind: "line", tone: "secondary", x: x2, x2, y, y2 },
      { kind: "line", x, x2, y, y2 },
      ...wings,
      { kind: "ellipse", rx: "4", ry: "4", tone: "ink", x, y },
      {
        kind: "text",
        size: "14",
        text: horizontal.quote,
        tone: "ink",
        x: "43",
        y: dy < 0 ? "190" : "20",
      },
      { kind: "text", size: "14", text: vertical.quote, tone: "ink", x: "175", y: "105" },
    ],
  };
}
