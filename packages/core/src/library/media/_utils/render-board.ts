import "server-only";
import { type ImageBoard } from "@zoonk/ai/tasks/images/image-scene-schema";
import { escapeHtml } from "@zoonk/utils/escape-html";
import sharp from "sharp";
import { loadBundledFonts } from "../../../images/text-fonts";
import { PICTURE_FONT } from "./render-diagram";

type Square = ImageBoard["rows"][number][number];
type Corner = { x: number; y: number };

const WIDTH = 1536;
const MARGIN = 48;
const MAX_SQUARE = 300;
const MAX_HEIGHT = 1024;

/** Room above the board for the arrow that says where a thing on it goes. */
const ARROW_BAND = 110;
const ARROW_LENGTH = 260;
const ARROW_UPRIGHT = 90;
const ARROW_HEAD = 34;
const ARROW_TURNS = { down: 90, left: 180, right: 0, up: 270 } as const;

const GRID = "#CBD5E1";
const INK = "#334155";
const SQUARE_FILL = "#F8FAFC";
const MARK_INSET = 10;
const HEX = /#[0-9a-f]{6}/iu;

/** Shares of a square. */
const ICON = 0.8;
const ICON_BESIDE_TEXT = 0.66;
const LETTER = 0.42;
const CORNER_LETTER = 0.2;
const CORNER_LETTER_CENTER = 0.17;
const ICON_REST = 0.04;
const TEXT_ROOM = 0.86;
/** About how wide a letter is for its height, so a word shrinks until it fits. */
const LETTER_WIDTH = 0.62;

function writeText({ size, text, x, y }: Corner & { size: number; text: string }): string {
  return `<text x="${String(x)}" y="${String(y)}" font-family="${PICTURE_FONT}" font-size="${String(size)}" font-weight="600" fill="${INK}" text-anchor="middle" dominant-baseline="central">${escapeHtml(text)}</text>`;
}

function fitText({ room, size, text }: { room: number; size: number; text: string }): number {
  return Math.min(size, room / (text.length * LETTER_WIDTH));
}

function drawSquare({
  accent,
  corner: { x, y },
  icons,
  side,
  square: { isMarked, text, thing },
}: {
  accent: string;
  corner: Corner;
  icons: ReadonlyMap<string, Uint8Array>;
  side: number;
  square: Square;
}): string {
  const icon = thing ? icons.get(thing) : undefined;
  const iconSide = side * (text ? ICON_BESIDE_TEXT : ICON);

  const iconY = text
    ? y + side * (1 - ICON_BESIDE_TEXT) - side * ICON_REST
    : y + (side - iconSide) / 2;

  const room = side * TEXT_ROOM;

  return [
    `<rect x="${String(x)}" y="${String(y)}" width="${String(side)}" height="${String(side)}" fill="${SQUARE_FILL}" stroke="${GRID}" stroke-width="5"/>`,
    isMarked &&
      `<rect x="${String(x + MARK_INSET)}" y="${String(y + MARK_INSET)}" width="${String(side - MARK_INSET * 2)}" height="${String(side - MARK_INSET * 2)}" rx="14" fill="none" stroke="${accent}" stroke-width="12"/>`,
    icon &&
      `<image x="${String(x + (side - iconSide) / 2)}" y="${String(iconY)}" width="${String(iconSide)}" height="${String(iconSide)}" href="data:image/png;base64,${Buffer.from(icon).toString("base64")}"/>`,
    text &&
      (icon
        ? writeText({
            size: fitText({ room, size: side * CORNER_LETTER, text }),
            text,
            x: x + side / 2,
            y: y + side * CORNER_LETTER_CENTER,
          })
        : writeText({
            size: fitText({ room, size: side * LETTER, text }),
            text,
            x: x + side / 2,
            y: y + side / 2,
          })),
  ]
    .filter(Boolean)
    .join("");
}

function drawArrow(arrow: NonNullable<ImageBoard["arrow"]>): string {
  const [half, tip] = [ARROW_LENGTH / 2, ARROW_LENGTH / 2 - ARROW_HEAD];
  const upright = arrow === "down" || arrow === "up";
  // Upright, it has only the band's height.
  const scale = upright ? ARROW_UPRIGHT / ARROW_LENGTH : 1;

  return `<g transform="translate(${String(WIDTH / 2)} ${String(MARGIN + ARROW_BAND / 2 - 12)}) rotate(${String(ARROW_TURNS[arrow])}) scale(${String(scale)})"><line x1="${String(-half)}" y1="0" x2="${String(tip)}" y2="0" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><polygon points="${String(half)},0 ${String(tip)},-26 ${String(tip)},26" fill="${INK}"/></g>`;
}

/** A board drawn from its squares: nothing in it is guessed, so it always shows what the words say. */
export async function renderBoard({
  accent,
  board: { arrow, rows },
  icons,
}: {
  accent: string;
  board: ImageBoard;
  /** A PNG for each look on the board. */
  icons: ReadonlyMap<string, Uint8Array>;
}): Promise<Uint8Array> {
  loadBundledFonts();

  const columns = rows[0]?.length ?? 1;
  const band = arrow ? ARROW_BAND : 0;

  const side = Math.floor(
    Math.min(
      MAX_SQUARE,
      (WIDTH - MARGIN * 2) / columns,
      (MAX_HEIGHT - MARGIN * 2 - band) / rows.length,
    ),
  );

  const left = (WIDTH - side * columns) / 2;
  const top = MARGIN + band;
  const height = top + side * rows.length + MARGIN;

  const squares = rows.flatMap((row, rowIndex) =>
    row.map((square, column) =>
      drawSquare({
        accent: HEX.exec(accent)?.[0] ?? INK,
        corner: { x: left + side * column, y: top + side * rowIndex },
        icons,
        side,
        square,
      }),
    ),
  );

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(height)}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    ...squares,
    arrow ? drawArrow(arrow) : "",
    "</svg>",
  ].join("");

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
