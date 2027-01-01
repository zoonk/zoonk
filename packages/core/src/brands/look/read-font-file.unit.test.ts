import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliCompressSync, deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readFontFile } from "./read-font-file";

const FONTS = join(import.meta.dirname, "../../images/fonts");
const PAGE_FONTS = join(import.meta.dirname, "../../library/drawings/page/fonts");

const BOMB_BYTES = 60_000_000;
const HEADER_BYTES = 48;

/** Small packed files that say they open into little and would fill the server. */
const BOMBS: Record<string, () => Buffer> = {
  "WOFF tables that share one": () => {
    const tags = ["cmap", "head", "hhea", "hmtx", "OS/2", "fvar"];
    const packed = deflateSync(Buffer.alloc(BOMB_BYTES / tags.length));
    const header = Buffer.alloc(44 + tags.length * 20);
    header.write("wOFF", 0, "latin1");
    header.writeUInt16BE(tags.length, 12);

    for (const [index, tag] of tags.entries()) {
      const at = 44 + index * 20;
      header.write(tag, at, "latin1");
      header.writeUInt32BE(header.byteLength, at + 4);
      header.writeUInt32BE(packed.byteLength, at + 8);
      header.writeUInt32BE(packed.byteLength + 1, at + 12);
    }

    return Buffer.concat([header, packed]);
  },
  "a WOFF table": () => {
    const packed = deflateSync(Buffer.alloc(BOMB_BYTES));
    const header = Buffer.alloc(64);
    header.write("wOFF", 0, "latin1");
    header.writeUInt16BE(1, 12);
    header.write("head", 44, "latin1");
    header.writeUInt32BE(header.byteLength, 48);
    header.writeUInt32BE(packed.byteLength, 52);
    header.writeUInt32BE(packed.byteLength + 1, 56);
    return Buffer.concat([header, packed]);
  },
  "a WOFF2 stream": () => {
    const packed = brotliCompressSync(Buffer.alloc(BOMB_BYTES));
    const header = Buffer.alloc(HEADER_BYTES);
    header.write("wOF2", 0, "latin1");
    header.writeUInt16BE(1, 12);
    header.writeUInt32BE(1000, 16);
    header.writeUInt32BE(packed.byteLength, 20);
    return Buffer.concat([header, Buffer.from([1, 54]), packed]);
  },
};

describe(readFontFile, () => {
  it("reads what a typeface weighs and takes up", async () => {
    const [plain, packed] = await Promise.all([
      readFile(join(FONTS, "Geist-Variable.ttf")),
      readFile(join(PAGE_FONTS, "geist-mono-latin.woff2")),
    ]);

    expect(readFontFile(plain)).toMatchObject({
      format: "truetype",
      weights: { from: 100, to: 900 },
    });

    expect(readFontFile(packed)).toMatchObject({ format: "woff2" });
    // Every letter of it is as wide as any other.
    expect(readFontFile(packed)?.metrics.width).toBeCloseTo(0.6, 2);
  });

  it.each(Object.entries(BOMBS))("never opens %s that would fill the server", (_, pack) => {
    const file = pack();

    expect(file.byteLength).toBeLessThan(100_000);
    expect(readFontFile(file)).toBeNull();
  });

  it("refuses what isn't a typeface, or stops halfway", async () => {
    const packed = await readFile(join(PAGE_FONTS, "geist-mono-latin.woff2"));

    expect(readFontFile(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(readFontFile(Buffer.from("wOF2"))).toBeNull();
    expect(readFontFile(Buffer.alloc(0))).toBeNull();
    expect(readFontFile(packed.subarray(0, packed.byteLength / 2))).toBeNull();
  });
});
