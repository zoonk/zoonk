import { crc32, deflateSync } from "node:zlib";

const WIDTH = 1024;
const CHANNELS = 3;
const LENGTH_BYTES = 4;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const BIT_DEPTH = 8;
const RGB = 2;
const UINT32 = 2 ** 32;

function chunk(type: string, data: Buffer): Buffer {
  const name = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);

  out.writeUInt32BE(data.length, 0);
  name.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length);

  return out;
}

/** The hash the page recomputes after decoding, so a damaged picture never shows a wrong page. */
export function payloadHash(bytes: Uint8Array): number {
  return bytes.reduce((hash, byte) => (Math.imul(hash, 31) + byte + UINT32) % UINT32, 0);
}

/**
 * Packs bytes into the pixels of a lossless RGB PNG, length first. T3 Code inlines a picture
 * given by absolute path but no script or file, so the page's text travels this way: exact, and
 * never retyped by the agent that shows it.
 */
export function bytesToPng(payload: Uint8Array): Buffer {
  const body = Buffer.alloc(LENGTH_BYTES + payload.length);
  body.writeUInt32BE(payload.length, 0);
  body.set(payload, LENGTH_BYTES);

  const rowBytes = WIDTH * CHANNELS;
  const height = Math.max(1, Math.ceil(body.length / rowBytes));
  const rows = Buffer.alloc(height * (1 + rowBytes));

  Array.from({ length: height }, (_, row) =>
    body.copy(rows, row * (1 + rowBytes) + 1, row * rowBytes, (row + 1) * rowBytes),
  );

  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(height, 4);
  header[8] = BIT_DEPTH;
  header[9] = RGB;

  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
