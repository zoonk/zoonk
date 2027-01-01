import { type FontTables } from "./font-tables";

/** Where a typeface keeps which of its drawings is which letter, and how wide each is. */
const LISTS = { countAt: 2, entry: 8, first: 4, offsetAt: 4 };
const WIDTHS_COUNT_AT = 34;
const WIDTH = 2;
const WIDTH_AND_SIDE = 4;

const SHORT_LIST = 4;
const SHORT = { bytesAt: 6, endsAt: 14, gap: 2 };
const LONG_LIST = 12;
const LONG = { countAt: 12, drawingAt: 8, entry: 12, first: 16, lastAt: 4 };

/** Every number a short list writes is in two bytes. */
const AROUND = 65_536;

type FindDrawing = (list: Buffer, letter: number) => number;

/** Ranges of letters by where each ends and starts, how far its drawings are, and where they're listed instead. */
const findInShortList: FindDrawing = (list, letter) => {
  const bytes = list.readUInt16BE(SHORT.bytesAt);
  const starts = SHORT.endsAt + bytes + SHORT.gap;
  let range = 0;

  while (range < bytes && letter > list.readUInt16BE(SHORT.endsAt + range)) {
    range += WIDTH;
  }

  const start = range < bytes ? list.readUInt16BE(starts + range) : Infinity;

  if (letter < start) {
    return 0;
  }

  const shift = list.readUInt16BE(starts + bytes + range);
  const listedAt = starts + bytes * 2 + range;
  const listed = list.readUInt16BE(listedAt);

  if (listed === 0) {
    return (letter + shift) % AROUND;
  }

  const drawing = list.readUInt16BE(listedAt + listed + (letter - start) * WIDTH);
  return drawing === 0 ? 0 : (drawing + shift) % AROUND;
};

const findInLongList: FindDrawing = (list, letter) => {
  const end = LONG.first + list.readUInt32BE(LONG.countAt) * LONG.entry;
  let at = LONG.first;

  while (at < end && letter > list.readUInt32BE(at + LONG.lastAt)) {
    at += LONG.entry;
  }

  const start = at < end ? list.readUInt32BE(at) : Infinity;
  return letter < start ? 0 : list.readUInt32BE(at + LONG.drawingAt) + letter - start;
};

const FINDERS = new Map([
  [SHORT_LIST, findInShortList],
  [LONG_LIST, findInLongList],
]);

function findDrawings(cmap: Buffer, letters: readonly number[]): number[] {
  const lists = Array.from({ length: cmap.readUInt16BE(LISTS.countAt) }, (_, list) =>
    cmap.subarray(cmap.readUInt32BE(LISTS.first + list * LISTS.entry + LISTS.offsetAt)),
  );

  const list = lists.find((each) => FINDERS.has(each.readUInt16BE(0)));
  const find = list && FINDERS.get(list.readUInt16BE(0));
  return find ? letters.map((letter) => find(list, letter)).filter((drawing) => drawing > 0) : [];
}

/** How wide each letter is, in the typeface's own units, without the ones it can't write. */
export function readLetterWidths(
  { hasPackedWidths, tables }: FontTables,
  letters: readonly number[],
): number[] {
  const [cmap, hhea, hmtx] = ["cmap", "hhea", "hmtx"].map((tag) => tables.get(tag));

  if (!cmap || !hhea || !hmtx) {
    return [];
  }

  // Past the last one it lists, every letter is as wide as that.
  const last = hhea.readUInt16BE(WIDTHS_COUNT_AT) - 1;

  return findDrawings(cmap, letters)
    .map((drawing) => Math.min(drawing, last))
    .map((place) =>
      // Packed, the widths follow each other after one byte about the rest.
      hmtx.readUInt16BE(hasPackedWidths ? 1 + place * WIDTH : place * WIDTH_AND_SIDE),
    );
}
