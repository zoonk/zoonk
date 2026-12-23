import { alignRows } from "./_utils/align-rows.ts";
import { findMarks } from "./_utils/find-marks.ts";
import { sampleAt } from "./_utils/image.ts";
import { CORNER_PATTERNS } from "./_utils/mark-shape.ts";
import { type PageMap, mapPage } from "./_utils/page-map.ts";
import { type ReadQuestion, readBubbles } from "./_utils/read-bubbles.ts";
import { readCode } from "./_utils/read-code.ts";
import { makePatternBook } from "./_utils/read-pattern.ts";
import { type SheetCode } from "./_utils/sheet-code.ts";
import { type GrayImage } from "./gray-image.ts";
import { type Box, type SheetPage } from "./layout-sheet.ts";

const CORNER_BOOK = makePatternBook(CORNER_PATTERNS);
/** One corner can be under a thumb. */
const MIN_CORNERS = 3;

export type FoundSheet = { code: SheetCode; toPicture: PageMap };

export type ReadSheet = {
  questions: ReadQuestion[];
  written: { number: number; picture: GrayImage }[];
};

/** Which sheet is in the picture and where, or null while there's none to be sure of. */
export function findSheet({
  image,
  page,
}: {
  image: GrayImage;
  /** Any page of the same paper size: the corners and the code never move. */
  page: Pick<SheetPage, "code" | "corners">;
}): FoundSheet | null {
  const marks = findMarks({ book: CORNER_BOOK, image });

  // Two of one corner means two sheets, and a guess between them could mix up two students.
  const found = marks.filter(
    (mark) => marks.filter((other) => other.index === mark.index).length === 1,
  );

  const toPicture = found.length >= MIN_CORNERS ? mapPage({ found, page }) : null;
  const code = toPicture && readCode({ box: page.code, image, toPicture });

  return code ? { code, toPicture } : null;
}

export function readSheet({
  image,
  page,
  toPicture,
}: {
  image: GrayImage;
  page: SheetPage;
  toPicture: PageMap;
}): ReadSheet {
  const rows = alignRows({ image, rows: page.bubbles, toPicture });

  return {
    questions: readBubbles({ image, page, rows, toPicture }),
    written: page.written.map(({ box, number }) => ({
      number,
      picture: cutOut({ box, image, toPicture }),
    })),
  };
}

const CUT_PIXELS_PER_MM = 8;

/** A part of the page, straightened. */
export function cutOut({
  box,
  image,
  toPicture,
}: {
  box: Box;
  image: GrayImage;
  toPicture: PageMap;
}): GrayImage {
  const width = Math.round(box.width * CUT_PIXELS_PER_MM);
  const height = Math.round(box.height * CUT_PIXELS_PER_MM);
  const data = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const point = toPicture(
        box.x + (x + 0.5) / CUT_PIXELS_PER_MM,
        box.y + (y + 0.5) / CUT_PIXELS_PER_MM,
      );

      data[y * width + x] = sampleAt(image, point.x, point.y);
    }
  }

  return { data, height, width };
}
