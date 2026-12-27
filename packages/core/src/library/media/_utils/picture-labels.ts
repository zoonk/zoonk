import "server-only";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type LessonDiagram } from "@zoonk/ai/tasks/images/lesson-diagram";
import { escapeHtml } from "@zoonk/utils/escape-html";
import sharp from "sharp";
import { DiagramFlawError } from "./diagram-shapes";

export type DiagramLabel = LessonDiagram["labels"][number];
export type Box = { height: number; width: number; x: number; y: number };
export type PlacedLabel = DiagramLabel & {
  box: Box;
  fontSize: number;
  lineBoxes: Box[];
  /** Whether its line ends with a dot. On a map one marks a place of its own, so a name's line has none. */
  pointer?: "dot" | "line";
};

export const PICTURE_FONT = "Geist";
const FONT_WEIGHTS = { bold: 600, regular: 400 } as const;
const COLORS = { dark: "#334155", white: "#ffffff" } as const;
const PILL_BORDER = "#e2e8f0";
const POINTER = "#64748b";

/** The smallest can still be read on a phone, where the picture is about 340 points wide. */
const FONT_SIZES = { large: 72, medium: 52, small: 44 } as const;
const PILL_PADDING = { x: 28, y: 16 } as const;
const MAX_PILL_RADIUS = 44;
const EDGE = 12;

/** Where a line's baseline sits below its center, for capitals and digits. */
const BASELINE = 0.355;
const LINE_HEIGHT = 1.2;

/** Two boxes may touch: their corners are round and their text sits well inside. */
const OVERLAP_TOLERANCE = 6;

const PLAIN_NUMBER = /^[-−+]?\d+(?:[.,]\d+)?$/u;

/** A label may break onto more lines than the scene wrote it on, also inside a long compound word. */
function readLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function withoutSpaces(text: string): string {
  return text.replaceAll(/\s+/gu, "");
}

/** The scene's label as drawn, also when a long word took a hyphen at its line break. */
function readLabel({ asked, text }: { asked: ReadonlySet<string>; text: string }): string {
  const written = withoutSpaces(text);

  return asked.has(written)
    ? written
    : withoutSpaces(text.replaceAll(/(?<=\p{L})-\n\s*(?=\p{L})/gu, ""));
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

function countByText(texts: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  texts.forEach((text) => counts.set(text, (counts.get(text) ?? 0) + 1));
  return counts;
}

function quoteTexts(entries: readonly [string, number][]): string {
  return entries.map(([text]) => `"${text}"`).join(", ");
}

/**
 * The text is the part the scene fixes word for word: every label once, and beyond them only the
 * numbers of an axis, so a drawing can neither drop a part's name nor write one nobody asked for. A
 * picture whose labels are numbers has no others, since a question asks what each one marks.
 */
export function assertSceneLabels({
  labels,
  scene,
}: {
  labels: readonly { text: string }[];
  scene: ImageScene;
}): void {
  const asked = countByText(scene.labels.map((label) => withoutSpaces(label.text)));
  const takesNumbers = [...asked.keys()].some((text) => !PLAIN_NUMBER.test(text));
  const names = new Set(asked.keys());
  const drawn = countByText(labels.map(({ text }) => readLabel({ asked: names, text })));

  const missing = [...asked].filter(([text, count]) => (drawn.get(text) ?? 0) < count);

  const extra = [...drawn].filter(
    ([text, count]) => count > (asked.get(text) ?? 0) && !(takesNumbers && PLAIN_NUMBER.test(text)),
  );

  if (missing.length > 0 || extra.length > 0) {
    throw new DiagramFlawError(
      [
        missing.length > 0 && `its labels leave out ${quoteTexts(missing)}`,
        extra.length > 0 && `its labels add ${quoteTexts(extra)}, which nobody asked for`,
      ]
        .filter(Boolean)
        .join("; "),
    );
  }
}

/** The weight goes in the markup: in the font's name Pango measures another one than it draws. */
async function measureWidth({
  size,
  text,
  weight,
}: {
  size: number;
  text: string;
  weight: DiagramLabel["weight"];
}): Promise<number> {
  const { width } = await sharp({
    text: {
      dpi: 72,
      font: `${PICTURE_FONT} ${String(size)}`,
      rgba: true,
      text: `<span font_weight="${String(FONT_WEIGHTS[weight])}">${escapeHtml(text)}</span>`,
    },
  }).metadata();

  return width;
}

export async function placeLabel({
  canvas,
  label,
}: {
  canvas: { height: number; width: number };
  label: DiagramLabel;
}): Promise<PlacedLabel> {
  const size = FONT_SIZES[label.size];
  const padding = label.style === "pill" ? PILL_PADDING : { x: 0, y: 0 };
  const lines = readLines(label.text);
  const height = size * (1 + (lines.length - 1) * LINE_HEIGHT) + padding.y * 2;

  const lineWidths = await Promise.all(
    lines.map((text) => measureWidth({ size, text, weight: label.weight })),
  );

  const textWidth = Math.max(...lineWidths);

  const width = Math.max(textWidth + padding.x * 2, label.style === "pill" ? height : 0);
  const asked = label.align === "left" ? label.x - padding.x : label.x - width / 2;
  const room = canvas.width - EDGE - width;

  // A centered label may slide back inside; a left-aligned one would leave its margin.
  if (room < EDGE || (label.align === "left" && asked > room)) {
    throw new DiagramFlawError(
      `"${lines.join(" ")}" doesn't fit across the picture: break it onto more lines`,
    );
  }

  const left = clamp(asked, EDGE, room);
  const top = clamp(label.y - height / 2, EDGE, canvas.height - height - EDGE);

  const lineBoxes = lineWidths.map((lineWidth, index) => ({
    height: size,
    width: lineWidth,
    x: label.align === "left" ? left + padding.x : left + (width - lineWidth) / 2,
    y: top + padding.y + index * size * LINE_HEIGHT,
  }));

  return {
    ...label,
    box: { height, width, x: left, y: top },
    fontSize: size,
    lineBoxes,
    x: left + width / 2,
    y: top + height / 2,
  };
}

export function overlaps(first: Box, second: Box): boolean {
  const across =
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);

  const down =
    Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);

  return across > OVERLAP_TOLERANCE && down > OVERLAP_TOLERANCE;
}

export function drawPointer({ pointer = "dot", pointTo, x, y }: PlacedLabel): string {
  if (!pointTo) {
    return "";
  }

  const at = { x: String(pointTo.x), y: String(pointTo.y) };

  const dot =
    pointer === "dot" ? `<circle cx="${at.x}" cy="${at.y}" r="9" fill="${POINTER}"/>` : "";

  return `<line x1="${String(x)}" y1="${String(y)}" x2="${at.x}" y2="${at.y}" stroke="${POINTER}" stroke-width="4" stroke-linecap="round"/>${dot}`;
}

export function drawLabel({ language, label }: { label: PlacedLabel; language: string }): string {
  const { align, box, color, fontSize, style, text, weight, y } = label;
  const padding = style === "pill" ? PILL_PADDING.x : 0;
  const x = align === "left" ? box.x + padding : label.x;

  const pill =
    style === "pill"
      ? `<rect x="${String(box.x)}" y="${String(box.y)}" width="${String(box.width)}" height="${String(box.height)}" rx="${String(Math.min(box.height / 2, MAX_PILL_RADIUS))}" fill="#ffffff" stroke="${PILL_BORDER}" stroke-width="3"/>`
      : "";

  const fill = style === "pill" ? COLORS.dark : COLORS[color];
  const lines = readLines(text);
  const firstBaseline = y + fontSize * (BASELINE - ((lines.length - 1) * LINE_HEIGHT) / 2);

  const written = lines
    .map(
      (line, index) =>
        `<tspan x="${String(x)}" y="${String(firstBaseline + index * fontSize * LINE_HEIGHT)}">${escapeHtml(line)}</tspan>`,
    )
    .join("");

  return `${pill}<text xml:lang="${language}" font-family="${PICTURE_FONT}" font-size="${String(fontSize)}" font-weight="${String(FONT_WEIGHTS[weight])}" fill="${fill}" text-anchor="${align === "left" ? "start" : "middle"}">${written}</text>`;
}

/** The same label with its center somewhere else. */
export function moveLabel({
  at,
  label,
}: {
  at: { x: number; y: number };
  label: PlacedLabel;
}): PlacedLabel {
  const move = (box: Box): Box => ({
    ...box,
    x: box.x + at.x - label.x,
    y: box.y + at.y - label.y,
  });

  return {
    ...label,
    ...at,
    box: move(label.box),
    lineBoxes: label.lineBoxes.map((box) => move(box)),
  };
}
