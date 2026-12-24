import "server-only";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import { type LessonDiagram, getCanvasSize } from "@zoonk/ai/tasks/images/lesson-diagram";
import sharp from "sharp";
import { loadBundledFonts } from "../../../images/text-fonts";
import { assertWrittenOnTheirShapes } from "./diagram-label-room";
import { DiagramFlawError, readDiagramShapes } from "./diagram-shapes";

type DiagramLabel = LessonDiagram["labels"][number];
type Box = { height: number; width: number; x: number; y: number };
type PlacedLabel = DiagramLabel & { box: Box; fontSize: number; lineBoxes: Box[] };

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

const ESCAPES: Record<string, string> = { '"': "&quot;", "&": "&amp;", "<": "&lt;", ">": "&gt;" };

export function escapeText(text: string): string {
  return text.replaceAll(/["&<>]/gu, (char) => ESCAPES[char] ?? char);
}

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
function assertSceneLabels({ labels, scene }: { labels: DiagramLabel[]; scene: ImageScene }): void {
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
      text: `<span font_weight="${String(FONT_WEIGHTS[weight])}">${escapeText(text)}</span>`,
    },
  }).metadata();

  return width;
}

async function placeLabel({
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

function overlaps(first: Box, second: Box): boolean {
  const across =
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);

  const down =
    Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);

  return across > OVERLAP_TOLERANCE && down > OVERLAP_TOLERANCE;
}

function assertApart(labels: readonly PlacedLabel[]): void {
  const clash = labels.flatMap((first, index) =>
    labels
      .slice(index + 1)
      .filter((second) => overlaps(first.box, second.box))
      .map((second) => `"${first.text}" and "${second.text}"`),
  );

  if (clash.length > 0) {
    throw new DiagramFlawError(`its labels cover each other: ${clash.join("; ")}`);
  }
}

function assertPointersInside({
  canvas,
  labels,
}: {
  canvas: { height: number; width: number };
  labels: readonly DiagramLabel[];
}): void {
  const lost = labels.filter(
    ({ pointTo }) =>
      pointTo &&
      (pointTo.x < 0 || pointTo.y < 0 || pointTo.x > canvas.width || pointTo.y > canvas.height),
  );

  if (lost.length > 0) {
    const names = lost.map(({ text }) => `"${text}"`).join(", ");
    throw new DiagramFlawError(`the pointers of ${names} end outside the canvas`);
  }
}

function drawPointer({ pointTo, x, y }: PlacedLabel): string {
  if (!pointTo) {
    return "";
  }

  const end = { x: String(pointTo.x), y: String(pointTo.y) };

  return `<line x1="${String(x)}" y1="${String(y)}" x2="${end.x}" y2="${end.y}" stroke="${POINTER}" stroke-width="4"/><circle cx="${end.x}" cy="${end.y}" r="9" fill="${POINTER}"/>`;
}

function drawLabel({ language, label }: { label: PlacedLabel; language: string }): string {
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
        `<tspan x="${String(x)}" y="${String(firstBaseline + index * fontSize * LINE_HEIGHT)}">${escapeText(line)}</tspan>`,
    )
    .join("");

  return `${pill}<text xml:lang="${language}" font-family="${PICTURE_FONT}" font-size="${String(fontSize)}" font-weight="${String(FONT_WEIGHTS[weight])}" fill="${fill}" text-anchor="${align === "left" ? "start" : "middle"}">${written}</text>`;
}

/**
 * Turns a calculated drawing into the same kind of picture an image model returns. Throws a
 * `DiagramFlawError` on a drawing it can't trust.
 */
export async function renderDiagram({
  canvas,
  diagram,
  language,
  scene,
}: {
  canvas: ImageCanvas;
  diagram: LessonDiagram;
  language: string;
  scene: ImageScene;
}): Promise<Uint8Array> {
  loadBundledFonts();
  assertSceneLabels({ labels: diagram.labels, scene });

  const size = getCanvasSize(canvas);
  assertPointersInside({ canvas: size, labels: diagram.labels });
  const shapes = readDiagramShapes(diagram.shapes);

  const labels = await Promise.all(
    diagram.labels.map((label) =>
      placeLabel({
        canvas: size,
        // Its line starts behind the label, so one that points at a part sits on a pill.
        label: label.pointTo ? { ...label, style: "pill" } : label,
      }),
    ),
  );

  assertApart(labels);
  await assertWrittenOnTheirShapes({ canvas: size, labels, shapes });

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size.width)}" height="${String(size.height)}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    shapes,
    ...labels.map((label) => drawPointer(label)),
    ...labels.map((label) => drawLabel({ label, language })),
    "</svg>",
  ].join("");

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
