import { brotliDecompressSync } from "node:zlib";
import { type FontFormat } from "./look-contract";

/** The largest real typefaces for a screen open into a few megabytes. */
const MOST_BYTES = 12_000_000;
const MOST_TABLES = 64;

/** Where each kind of packed file lists its tables, and what each entry takes up. */
const TABLES_AT = 12;
const WOFF = { entries: 44, entry: 20, unpackedAt: 12 };
const WOFF2 = { entries: 48, packedAt: 20 };

/** A table's first byte is its tag's number, and over it how the table was rewritten to pack better. */
const TAGS = 64;
const LONG_TAG = 63;
const LONG_TAG_BYTES = 4;
const LEFT_AS_IT_WAS = 3;
/** The outlines and where each starts, which are rewritten unless they say otherwise. */
const OUTLINES = 10;
const OUTLINE_PLACES = 11;

const SEVEN_BITS = 128;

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

function skipTable(file: Buffer, at: number): number {
  const first = file.readUInt8(at);
  const tag = first % TAGS;
  const version = Math.floor(first / TAGS);
  const afterTag = at + 1 + (tag === LONG_TAG ? LONG_TAG_BYTES : 0);
  const { next } = readNumber(file, afterTag);
  const isOutline = tag === OUTLINES || tag === OUTLINE_PLACES;
  const isRewritten = isOutline ? version !== LEFT_AS_IT_WAS : version !== 0;
  return isRewritten ? readNumber(file, next).next : next;
}

function sizeOfWoff2(file: Buffer, tables: number): number {
  let at = WOFF2.entries;

  for (let table = 0; table < tables; table += 1) {
    at = skipTable(file, at);
  }

  const packed = file.subarray(at, at + file.readUInt32BE(WOFF2.packedAt));
  return brotliDecompressSync(packed, { maxOutputLength: MOST_BYTES }).byteLength;
}

function sizeOfWoff(file: Buffer, tables: number): number {
  return Array.from({ length: tables }, (_, table) =>
    file.readUInt32BE(WOFF.entries + table * WOFF.entry + WOFF.unpackedAt),
  ).reduce((sum, size) => sum + size, 0);
}

/**
 * Whether a typeface's file opens into one a server can hold. A small one can be packed to fill it,
 * and what it says of its own size is only a claim. Throws for a file that isn't what it says.
 */
export function opensInReason(file: Buffer, format: FontFormat): boolean {
  if (format !== "woff" && format !== "woff2") {
    return true;
  }

  const tables = file.readUInt16BE(TABLES_AT);

  return (
    tables <= MOST_TABLES &&
    (format === "woff" ? sizeOfWoff(file, tables) : sizeOfWoff2(file, tables)) <= MOST_BYTES
  );
}
