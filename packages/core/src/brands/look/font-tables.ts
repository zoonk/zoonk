import { brotliDecompressSync, inflateSync } from "node:zlib";
import { type FontFormat } from "./look-contract";

/**
 * A typeface's file as the tables it holds, unpacked once and never past a limit: a small file can
 * be packed to open into one that fills the server, and what it says of its own size is a claim.
 */
export type FontTables = {
  format: FontFormat;
  /** Its letters' widths, as WOFF2 packs them, without what stands between them. */
  hasPackedWidths: boolean;
  tables: Map<string, Buffer>;
};

/** The largest real typefaces for a screen open into a few megabytes. */
const MOST_BYTES = 12_000_000;
const MOST_TABLES = 64;

const TAG = 4;

const LAYOUT = {
  opentype: { countAt: 4, entry: 16, first: 12, lengthAt: 12, offsetAt: 8 },
  woff: { countAt: 12, entry: 20, first: 44, lengthAt: 8, offsetAt: 4, openedAt: 12 },
  woff2: { countAt: 12, first: 48, packedAt: 20 },
};

const SIGNATURES: Record<string, FontFormat> = {
  "\u0000\u0001\u0000\u0000": "truetype",
  OTTO: "opentype",
  true: "truetype",
  wOF2: "woff2",
  wOFF: "woff",
};

/** The numbers WOFF2 writes for the tables read here. */
const WEIGHT_NUMBER = 6;
const AXES_NUMBER = 47;

const KNOWN_TAGS = new Map([
  [0, "cmap"],
  [1, "head"],
  [2, "hhea"],
  [3, "hmtx"],
  [WEIGHT_NUMBER, "OS/2"],
  [AXES_NUMBER, "fvar"],
]);

const TAGS = 64;
const WRITTEN_TAG = 63;
const LEFT_AS_IT_WAS = 3;
const OUTLINES = new Set(["10", "11"]);
const SEVEN_BITS = 128;

const readTag = (file: Buffer, at: number) => file.toString("latin1", at, at + TAG);

function countTables(file: Buffer, at: number): number {
  const count = file.readUInt16BE(at);

  if (count > MOST_TABLES) {
    throw new Error("A typeface with more tables than any has");
  }

  return count;
}

function openPlain(file: Buffer): Map<string, Buffer> {
  const { countAt, entry, first, lengthAt, offsetAt } = LAYOUT.opentype;

  return new Map(
    Array.from({ length: countTables(file, countAt) }, (_, table) => {
      const at = first + table * entry;
      const from = file.readUInt32BE(at + offsetAt);
      return [readTag(file, at), file.subarray(from, from + file.readUInt32BE(at + lengthAt))];
    }),
  );
}

const READ_TAGS = new Set(KNOWN_TAGS.values());

/** One limit for the whole file, whose tables can all name the same packed bytes. */
function openWoff(file: Buffer): Map<string, Buffer> {
  const { countAt, entry, first, lengthAt, offsetAt, openedAt } = LAYOUT.woff;
  const end = first + countTables(file, countAt) * entry;
  const tables = new Map<string, Buffer>();
  let left = MOST_BYTES;

  for (let at = first; at < end; at += entry) {
    const tag = readTag(file, at);

    if (READ_TAGS.has(tag) && !tables.has(tag)) {
      const from = file.readUInt32BE(at + offsetAt);
      const length = file.readUInt32BE(at + lengthAt);
      const packed = file.subarray(from, from + length);
      const isPacked = length < file.readUInt32BE(at + openedAt);
      const opened = isPacked ? inflateSync(packed, { maxOutputLength: left }) : packed;
      tables.set(tag, opened);
      left -= opened.byteLength;
    }
  }

  return tables;
}

/** A number in as many bytes as it needs, seven bits in each. */
function readNumber(file: Buffer, at: number): { next: number; value: number } {
  let value = 0;
  let next = at;
  let byte = SEVEN_BITS;

  while (byte >= SEVEN_BITS) {
    byte = file.readUInt8(next);
    value = value * SEVEN_BITS + (byte % SEVEN_BITS);
    next += 1;
  }

  return { next, value };
}

type Entry = { isRewritten: boolean; length: number; next: number; tag: string };

function readEntry(file: Buffer, at: number): Entry {
  const first = file.readUInt8(at);
  const number = first % TAGS;
  const version = Math.floor(first / TAGS);
  const isWritten = number === WRITTEN_TAG;
  const tag = isWritten ? readTag(file, at + 1) : (KNOWN_TAGS.get(number) ?? String(number));
  const own = readNumber(file, at + 1 + (isWritten ? TAG : 0));
  const isRewritten = OUTLINES.has(tag) ? version !== LEFT_AS_IT_WAS : version !== 0;
  const kept = isRewritten ? readNumber(file, own.next) : own;
  return { isRewritten, length: kept.value, next: kept.next, tag };
}

/** One stream holds every table, one after the other. */
function openWoff2(file: Buffer): Pick<FontTables, "hasPackedWidths" | "tables"> {
  const { countAt, first, packedAt } = LAYOUT.woff2;
  const entries: Entry[] = [];

  for (let left = countTables(file, countAt); left > 0; left -= 1) {
    entries.push(readEntry(file, entries.at(-1)?.next ?? first));
  }

  const packedFrom = entries.at(-1)?.next ?? first;

  const opened = brotliDecompressSync(
    file.subarray(packedFrom, packedFrom + file.readUInt32BE(packedAt)),
    { maxOutputLength: MOST_BYTES },
  );

  const tables = new Map<string, Buffer>();
  let from = 0;

  for (const { length, tag } of entries) {
    tables.set(tag, opened.subarray(from, from + length));
    from += length;
  }

  return {
    hasPackedWidths: entries.some(({ isRewritten, tag }) => tag === "hmtx" && isRewritten),
    tables,
  };
}

/** Null for a file that isn't a typeface. Throws for one that isn't what it says. */
export function openFont(file: Buffer): FontTables | null {
  const format = SIGNATURES[readTag(file, 0)];

  if (!format) {
    return null;
  }

  if (format === "woff2") {
    return { format, ...openWoff2(file) };
  }

  return {
    format,
    hasPackedWidths: false,
    tables: format === "woff" ? openWoff(file) : openPlain(file),
  };
}
