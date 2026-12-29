import "server-only";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import sharp from "sharp";
import { layOutCounted } from "../../lessons/heard/counted-layout";

/** The share of its place a thing fills, so no two touch. */
const FILL = 0.88;

/** Exactly as many of one thing as a child has to count, all alike, in the groups they're told about. */
export async function renderCounted({
  canvas,
  groups,
  icon,
}: {
  canvas: ImageCanvas;
  groups: readonly number[];
  icon: Uint8Array;
}): Promise<Uint8Array> {
  const { height, places, side, width } = layOutCounted({ canvas, groups: [...groups] });
  const size = Math.floor(side * FILL);

  const one = await sharp(icon)
    .trim()
    .resize({ background: "#ffffff00", fit: "contain", height: size, width: size })
    .png()
    .toBuffer();

  const picture = await sharp({ create: { background: "#ffffff", channels: 3, height, width } })
    .composite(
      places.map(({ x, y }) => ({
        input: one,
        left: Math.round(x + (side - size) / 2),
        top: Math.round(y + (side - size) / 2),
      })),
    )
    .png()
    .toBuffer();

  return new Uint8Array(picture);
}
