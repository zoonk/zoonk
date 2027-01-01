import "server-only";
import { type FontTables, openFont } from "./font-tables";
import { readLetterWidths } from "./letter-widths";
import { type FontFormat, type FontMetrics } from "./look-contract";

const HEAD = { unitsAt: 18 };
const HHEA = { ascentAt: 4, descentAt: 6, lineGapAt: 8 };
const OS2 = { averageAt: 2, styleAt: 62, weightAt: 4 };
/** What's in a style's number when its letters are drawn italic, and when they only lean. */
const SLANTS = { italic: 1, oblique: 512 };
const FVAR = { axesAt: 4, countAt: 8, entryAt: 10, maxAt: 12, minAt: 4, tag: 4 };
/** A number with its fraction in the lower half of four bytes. */
const FIXED = 65_536;

const LIGHTEST = 1;
const HEAVIEST = 1000;

/** The letters of an average text, as often as they come. The faces a page shows meanwhile are measured by it too. */
const AVERAGE_TEXT = "aaabcdeeeefghiijklmnnoopqrrssttuvwxyz      ";

export type ReadFont = {
  format: FontFormat;
  /** Italics, which a page has no use for. */
  isSlanted: boolean;
  metrics: FontMetrics;
  weights: { from: number; to: number };
};

function measureWidth(font: FontTables, average: number): number {
  const letters = Array.from(AVERAGE_TEXT, (letter) => letter.codePointAt(0) ?? 0);
  const widths = readLetterWidths(font, letters);

  // One with none of our letters, such as a Japanese one, says its own average.
  return widths.length > 0
    ? widths.reduce((sum, width) => sum + width, 0) / widths.length
    : average;
}

/** How light and how heavy one file can write. */
function readWeightAxis(fvar: Buffer): { from: number; to: number } | null {
  const first = fvar.readUInt16BE(FVAR.axesAt);
  const entry = fvar.readUInt16BE(FVAR.entryAt);

  const at = Array.from(
    { length: fvar.readUInt16BE(FVAR.countAt) },
    (_, axis) => first + axis * entry,
  ).find((axis) => fvar.toString("latin1", axis, axis + FVAR.tag) === "wght");

  return at === undefined
    ? null
    : {
        from: fvar.readInt32BE(at + FVAR.minAt) / FIXED,
        to: fvar.readInt32BE(at + FVAR.maxAt) / FIXED,
      };
}

function toWeight(weight: number): number {
  return Math.round(Math.min(HEAVIEST, Math.max(LIGHTEST, weight)));
}

function readFont(font: FontTables): ReadFont | null {
  const [fvar, head, hhea, os2] = ["fvar", "head", "hhea", "OS/2"].map((tag) =>
    font.tables.get(tag),
  );

  const units = head?.readUInt16BE(HEAD.unitsAt);

  if (!hhea || !os2 || !units) {
    return null;
  }

  const own = os2.readUInt16BE(OS2.weightAt);
  const { from, to } = (fvar && readWeightAxis(fvar)) ?? { from: own, to: own };

  return {
    format: font.format,
    isSlanted: Object.values(SLANTS).some(
      (slant) => Math.floor(os2.readUInt16BE(OS2.styleAt) / slant) % 2 === 1,
    ),
    metrics: {
      ascent: hhea.readInt16BE(HHEA.ascentAt) / units,
      descent: Math.abs(hhea.readInt16BE(HHEA.descentAt)) / units,
      lineGap: Math.max(0, hhea.readInt16BE(HHEA.lineGapAt)) / units,
      width: Math.abs(measureWidth(font, os2.readInt16BE(OS2.averageAt))) / units,
    },
    weights: { from: toWeight(from), to: toWeight(to) },
  };
}

/** What a typeface's file says of itself. Null for anything a browser couldn't write with. */
export function readFontFile(bytes: Uint8Array): ReadFont | null {
  try {
    const font = openFont(Buffer.from(bytes));
    const read = font && readFont(font);
    return read && read.metrics.width > 0 ? read : null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- Whoever sent it hears it can't be read.
  } catch {
    return null;
  }
}
