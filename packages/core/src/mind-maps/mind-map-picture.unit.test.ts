import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { finishMindMapPicture } from "./mind-map-picture";

const SIDE = 1024;
const SUMMARY_HEIGHT = 60;
const SMALLEST_STRIP = 22;

/** Where the mark goes, short of the sides a smaller drawing leaves blank. */
const CORNER = { left: SIDE - 120, width: 100 };

/** A white sheet whose last drawn thing is a black box, `strip` rows above the bottom edge. */
async function drawSheet(strip: number): Promise<Buffer> {
  const summary = await sharp({
    create: { background: "#000", channels: 3, height: SUMMARY_HEIGHT, width: SIDE },
  })
    .png()
    .toBuffer();

  return sharp({ create: { background: "#fff", channels: 3, height: SIDE, width: SIDE } })
    .composite([{ input: summary, left: 0, top: SIDE - strip - SUMMARY_HEIGHT }])
    .png()
    .toBuffer();
}

async function readCornerRows({
  from,
  picture,
  to,
}: {
  from: number;
  picture: Buffer;
  to: number;
}): Promise<number[]> {
  const pixels = await sharp(picture)
    .extract({ ...CORNER, height: to - from, top: from })
    .greyscale()
    .raw()
    .toBuffer();

  return [...pixels];
}

describe(finishMindMapPicture, () => {
  it.each([{ strip: 40 }, { strip: 22 }, { strip: 0 }])(
    "stamps the mark under the drawing, never on it, with a blank strip of $strip rows",
    async ({ strip }) => {
      const picture = await finishMindMapPicture(await drawSheet(strip));
      const summaryBottom = SIDE - Math.max(strip, SMALLEST_STRIP);

      const summary = await readCornerRows({
        from: summaryBottom - SUMMARY_HEIGHT + 4,
        picture,
        to: summaryBottom - 1,
      });

      const blank = await readCornerRows({ from: summaryBottom + 4, picture, to: SIDE });

      expect(Math.max(...summary)).toBeLessThan(60);
      expect(Math.min(...blank)).toBeLessThan(200);
    },
  );
});
