import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderCounted } from "./render-counted";

const SIDE = 96;

/** How many separate things are in the picture, as a child would count them. */
async function countThings(picture: Uint8Array): Promise<number> {
  const { data, info } = await sharp(picture)
    .resize({ width: SIDE })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const left = new Set([...data.keys()].filter((index) => (data[index] ?? 255) < 128));
  let things = 0;

  for (const start of left) {
    const open = [start];
    things += 1;

    while (open.length > 0) {
      const at = open.pop() ?? 0;
      left.delete(at);

      open.push(
        ...[at - 1, at + 1, at - info.width, at + info.width].filter((next) => left.has(next)),
      );
    }
  }

  return things;
}

const drawIcon = () =>
  sharp({ create: { background: "#000", channels: 4, height: 64, width: 64 } })
    .png()
    .toBuffer();

/** How wide the things in the picture are together, as a share of it. */
async function measureWidth(picture: Uint8Array): Promise<number> {
  const { info } = await sharp(picture).trim().toBuffer({ resolveWithObject: true });
  const { width } = await sharp(picture).metadata();
  return info.width / width;
}

describe(renderCounted, () => {
  it("draws one answer's thing no bigger than another's two", async () => {
    const icon = await drawIcon();

    const [one, two] = await Promise.all(
      [[1], [2]].map(async (groups) =>
        measureWidth(await renderCounted({ canvas: "square", groups, icon })),
      ),
    );

    expect(one).toBeLessThan((two ?? 0) / 2);
  });

  it.each([
    [[1], "square"],
    [[4], "square"],
    [[7], "square"],
    [[10], "square"],
    [[2, 1], "landscape"],
    [[8, 2], "landscape"],
  ] as const)("draws exactly %j on a %s picture, each apart", async (groups, canvas) => {
    const icon = await drawIcon();
    const picture = await renderCounted({ canvas, groups, icon });
    const total = groups.reduce((sum: number, group) => sum + group, 0);

    await expect(countThings(picture)).resolves.toBe(total);
  });
});
