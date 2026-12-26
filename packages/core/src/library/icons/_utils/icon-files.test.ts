import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { blankIcon, drawnIcon } from "../_test-utils/icon-images";
import { toIconFiles } from "./icon-files";

async function readPixel(file: Buffer, left: number, top: number) {
  const pixel = sharp(file).ensureAlpha().extract({ height: 1, left, top, width: 1 });
  return [...(await pixel.raw().toBuffer())];
}

describe(toIconFiles, () => {
  it("makes square 256 and 96 px WebP files with a transparent outside and a white border", async () => {
    const { large, small } = await toIconFiles(await drawnIcon());

    await expect(sharp(large).metadata()).resolves.toMatchObject({
      format: "webp",
      hasAlpha: true,
      height: 256,
      width: 256,
    });

    await expect(sharp(small).metadata()).resolves.toMatchObject({ height: 96, width: 96 });
    await expect(readPixel(large, 0, 0)).resolves.toMatchObject({ 3: 0 });
    await expect(readPixel(large, 11, 128)).resolves.toStrictEqual([255, 255, 255, 255]);
  });

  it("clears a pale patch and a soft shadow a model paints around the drawing, and keeps what's white inside it", async () => {
    const { large } = await toIconFiles(await drawnIcon({ fill: "#fff", patch: true }));

    const [outline = 255] = await readPixel(large, 128, 20);

    expect(outline).toBeLessThan(16);
    await expect(readPixel(large, 128, 128)).resolves.toStrictEqual([255, 255, 255, 255]);
  });

  it("refuses a file with no drawing, a drawing on a dark background, and bytes that aren't an image", async () => {
    await expect(toIconFiles(await blankIcon())).rejects.toThrow("no drawing");

    await expect(toIconFiles(await drawnIcon({ background: "#1E293B" }))).rejects.toThrow(
      "no drawing",
    );

    await expect(toIconFiles(new Uint8Array([1, 2, 3]))).rejects.toThrow("isn't an image");
  });
});
