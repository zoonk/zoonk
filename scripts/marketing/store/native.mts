import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { type Request } from "./composition.mts";

const displays = {
  duo: { crop: { height: 1932, left: 0, top: 0, width: 2592 }, height: 2006, width: 2852 },
  foldable: { crop: { height: 1944, left: 0, top: 120, width: 2076 }, height: 2152, width: 2076 },
};

export async function prepareNative(
  jobs: Request[],
  root: string | undefined,
  locale: string,
  out: string,
) {
  await mkdir(out, { recursive: true });
  const captures = new Map<string, (typeof displays)[keyof typeof displays]>();

  for (const { canvas, scene } of jobs) {
    if (
      (canvas.id === "duo" || canvas.id === "foldable") &&
      (scene === "lesson" || scene === "earth")
    ) {
      captures.set(`${canvas.id}.${scene}.png`, displays[canvas.id]);
    }
  }

  await Promise.all(
    [...captures].map(async ([file, display]) => {
      if (!root) {
        throw new Error(`Pass --native <capture folder> with ${locale}/${file}`);
      }

      const path = join(root, locale, file);
      const image = sharp(path);
      const { width, height } = await image.metadata();

      if (width !== display.width || height !== display.height) {
        throw new Error(
          `Expected the open display at ${display.width} × ${display.height} in ${path}`,
        );
      }

      await image.extract(display.crop).png().toFile(join(out, file));
    }),
  );
}
