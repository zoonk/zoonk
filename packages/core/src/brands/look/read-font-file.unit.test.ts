import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliCompressSync, deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readFontFile } from "./read-font-file";

const FONTS = join(import.meta.dirname, "../../images/fonts");
const PAGE_FONTS = join(import.meta.dirname, "../../library/drawings/page/fonts");

const BOMB_BYTES = 60_000_000;

/** A small packed file with one table that opens into far more than it says. */
function bomb(kind: "wOF2" | "wOFF"): Buffer {
  const zeros = Buffer.alloc(BOMB_BYTES);
  const packed = kind === "wOF2" ? brotliCompressSync(zeros) : deflateSync(zeros);
  const header = Buffer.alloc(kind === "wOF2" ? 48 : 64);
  header.write(kind, 0, "latin1");
  header.writeUInt32BE(0x00_01_00_00, 4);
  header.writeUInt16BE(1, 12);
  header.writeUInt32BE(1000, 16);

  if (kind === "wOF2") {
    header.writeUInt32BE(packed.byteLength, 20);
    return Buffer.concat([header, Buffer.from([0, 100]), packed]);
  }

  header.writeUInt32BE(header.byteLength, 48);
  header.writeUInt32BE(packed.byteLength, 52);
  header.writeUInt32BE(BOMB_BYTES, 56);
  return Buffer.concat([header, packed]);
}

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

  it.each(["wOF2", "wOFF"] as const)(
    "never opens a small %s that would fill the server",
    (kind) => {
      const file = bomb(kind);

      expect(file.byteLength).toBeLessThan(100_000);
      expect(readFontFile(file)).toBeNull();
    },
  );

  it("refuses what isn't a typeface", () => {
    expect(readFontFile(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(readFontFile(Buffer.from("wOF2"))).toBeNull();
    expect(readFontFile(Buffer.alloc(0))).toBeNull();
  });
});
