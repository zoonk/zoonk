import "server-only";
import { type Font, create } from "fontkitten";
import { type FontFormat, type FontMetrics } from "./look-contract";

const SIGNATURE_BYTES = 4;

const SIGNATURES: Record<string, FontFormat> = {
  "\u0000\u0001\u0000\u0000": "truetype",
  OTTO: "opentype",
  true: "truetype",
  wOF2: "woff2",
  wOFF: "woff",
};

/** Where a packed file says how large it is once it's opened. */
const OPENED_SIZE_AT = 16;
const MOST_OPENED_BYTES = 12_000_000;

const LIGHTEST = 1;
const HEAVIEST = 1000;

/** The letters of an average text, as often as they come. The faces a page shows meanwhile are measured by it too. */
const AVERAGE_TEXT = "aaabcdeeeefghiijklmnnoopqrrssttuvwxyz      ".split("");

export type ReadFont = {
  family: string;
  format: FontFormat;
  /** Italics, which a page has no use for. */
  isSlanted: boolean;
  metrics: FontMetrics;
  weights: { from: number; to: number };
};

function readFormat(bytes: Buffer): FontFormat | null {
  return SIGNATURES[bytes.toString("latin1", 0, SIGNATURE_BYTES)] ?? null;
}

/** A small file can open into one that fills the server. */
function opensTooLarge(bytes: Buffer, format: FontFormat): boolean {
  return (
    (format === "woff" || format === "woff2") &&
    bytes.readUInt32BE(OPENED_SIZE_AT) > MOST_OPENED_BYTES
  );
}

function measureWidth(font: Font): number {
  const drawn = AVERAGE_TEXT.map((letter) => letter.codePointAt(0) ?? 0).filter((point) =>
    font.hasGlyphForCodePoint(point),
  );

  const widths = drawn.map((point) => font.glyphForCodePoint(point).advanceWidth);
  const total = widths.reduce((sum, width) => sum + width, 0);

  // One with none of our letters, such as a Japanese one, says its own average.
  return total > 0 ? total / widths.length : font["OS/2"].xAvgCharWidth;
}

function toWeight(weight: number): number {
  return Math.round(Math.min(HEAVIEST, Math.max(LIGHTEST, weight)));
}

function readWeights(font: Font): ReadFont["weights"] {
  const axis = font.variationAxes.wght;
  const own = font["OS/2"].usWeightClass;
  return { from: toWeight(axis?.min ?? own), to: toWeight(axis?.max ?? own) };
}

function isSlanted(font: Font): boolean {
  const { italic, oblique } = font["OS/2"].fsSelection;
  return italic || oblique || font.italicAngle !== 0;
}

/** What a typeface's file says of itself. Null for anything a browser couldn't write with. */
export function readFontFile(bytes: Uint8Array): ReadFont | null {
  const file = Buffer.from(bytes);

  try {
    const format = readFormat(file);

    if (!format || opensTooLarge(file, format)) {
      return null;
    }

    const font = create(file);

    if (font.isCollection) {
      return null;
    }

    const { ascent, descent, familyName, lineGap, unitsPerEm } = font;

    return {
      family: familyName,
      format,
      isSlanted: isSlanted(font),
      metrics: {
        ascent: ascent / unitsPerEm,
        descent: Math.abs(descent) / unitsPerEm,
        lineGap: lineGap / unitsPerEm,
        width: measureWidth(font) / unitsPerEm,
      },
      weights: readWeights(font),
    };
    // oxlint-disable-next-line zoonk/no-silent-catch -- Whoever sent it hears it can't be read.
  } catch {
    return null;
  }
}
