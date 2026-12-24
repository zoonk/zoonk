import sharp from "sharp";

/** Where an `.ico` keeps each fact, in bytes. */
const FILE = { count: 4, entries: 6, type: 2 };
const ENTRY = { bytes: 16, length: 8, offset: 12 };
const BITMAP = { bitsPerPixel: 14, height: 8, width: 4 };

const ICON_TYPE = 1;
const PNG_NAME = { end: 4, start: 1 };
const BITS_PER_PIXEL = 32;
const CHANNELS = 4;
const MAX_EDGE = 256;

/** A PNG of the file's bitmap, which is stored bottom row first and as blue, green, red. */
async function readBitmap(bitmap: Buffer): Promise<Uint8Array | null> {
  const start = bitmap.readUInt32LE(0);
  const width = bitmap.readInt32LE(BITMAP.width);
  /** Written as twice the picture's own, since its mask follows it. */
  const height = bitmap.readInt32LE(BITMAP.height) / 2;
  const length = width * height * CHANNELS;
  const pixels = bitmap.subarray(start, start + length);
  const isSized = [width, height].every((edge) => edge > 0 && edge <= MAX_EDGE);
  const hasAlpha = bitmap.readUInt16LE(BITMAP.bitsPerPixel) === BITS_PER_PIXEL;

  if (!hasAlpha || !isSized || pixels.length < length) {
    return null;
  }

  return sharp(pixels, { raw: { channels: CHANNELS, height, width } })
    .flip()
    .recomb([
      [0, 0, 1],
      [0, 1, 0],
      [1, 0, 0],
    ])
    .png()
    .toBuffer();
}

function isIco(file: Buffer): boolean {
  return (
    file.length > FILE.entries + ENTRY.bytes &&
    file.readUInt16LE(0) === 0 &&
    file.readUInt16LE(FILE.type) === ICON_TYPE
  );
}

/** The largest picture in an `.ico`, which sharp can't open; the same bytes for any other file. */
export async function openIco(file: Uint8Array): Promise<Uint8Array | null> {
  const ico = Buffer.from(file.buffer, file.byteOffset, file.byteLength);

  if (!isIco(ico)) {
    return file;
  }

  const pictures = Array.from({ length: ico.readUInt16LE(FILE.count) }, (_, index) => {
    const entry = FILE.entries + index * ENTRY.bytes;
    const offset = ico.readUInt32LE(entry + ENTRY.offset);

    return {
      data: ico.subarray(offset, offset + ico.readUInt32LE(entry + ENTRY.length)),
      edge: ico.readUInt8(entry) || MAX_EDGE,
    };
  });

  const [largest] = pictures.toSorted((first, second) => second.edge - first.edge);

  if (!largest) {
    return null;
  }

  const isPng = largest.data.toString("latin1", PNG_NAME.start, PNG_NAME.end) === "PNG";
  return isPng ? largest.data : readBitmap(largest.data);
}
