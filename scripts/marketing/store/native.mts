import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { type Request } from "./composition.mts";

const displays = {
  duo: { crop: { height: 1932, left: 0, top: 0, width: 2592 }, height: 2006, width: 2852 },
  foldable: { crop: { height: 1944, left: 0, top: 120, width: 2076 }, height: 2152, width: 2076 },
};

export function nativeScene({ canvas, scene, market }: Request) {
  if (canvas.id !== "duo" && canvas.id !== "foldable") {
    return null;
  }

  if (["exam", "retry", "work"].includes(scene)) {
    return `${scene}.${market}`;
  }

  return ["lesson", "earth", "duel", "mock"].includes(scene) ? scene : null;
}

export async function prepareNative(
  jobs: Request[],
  root: string | undefined,
  locale: string,
  out: string,
) {
  await mkdir(out, { recursive: true });

  const captures = new Map<
    string,
    { display: (typeof displays)[keyof typeof displays]; mock: boolean }
  >();

  for (const job of jobs) {
    const { id } = job.canvas;
    const scene = nativeScene(job);

    if (scene && (id === "duo" || id === "foldable")) {
      captures.set(`${id}.${scene}.png`, {
        display: displays[id],
        mock: id === "duo" && scene === "mock",
      });
    }
  }

  await Promise.all(
    [...captures].map(async ([file, { display, mock }]) => {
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

      const crop = mock ? { ...display.crop, height: 1740 } : display.crop;
      await image.extract(crop).png().toFile(join(out, file));
    }),
  );
}
