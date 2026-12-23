import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readIconColor } from "./brand-color";

function icon({ background, mark }: { background: string; mark: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${background}"/><rect x="16" y="16" width="32" height="32" fill="${mark}"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe(readIconColor, () => {
  it("reads the color an icon shows, whether it fills it or marks it", async () => {
    await expect(readIconColor(await icon({ background: "#1f7a4d", mark: "#fff" }))).resolves.toBe(
      "#1f7a4d",
    );

    await expect(readIconColor(await icon({ background: "#fff", mark: "#1f7a4d" }))).resolves.toBe(
      "#1f7a4d",
    );
  });

  it("finds none in a black and white icon", async () => {
    await expect(
      readIconColor(await icon({ background: "#000", mark: "#fff" })),
    ).resolves.toBeNull();
  });
});
