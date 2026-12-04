import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import { writeSquint } from "./squint.mts";

async function squinted({ height, width }: { height: number; width: number }) {
  const folder = mkdtempSync(join(tmpdir(), "squint-"));
  const picture = join(folder, "screen.png");
  const output = join(folder, "screen.squint.png");

  await sharp({ create: { background: "#fff", channels: 3, height, width } })
    .png()
    .toFile(picture);

  await writeSquint(picture, output);
  const size = await sharp(output).metadata();
  return { height: size.height, width: size.width };
}

describe("a squint copy", () => {
  it("is the whole of a phone's screen, at a phone's width", async () => {
    assert.deepEqual(await squinted({ height: 2622, width: 1206 }), { height: 848, width: 390 });
  });

  it("keeps only the first screen of a whole page", async () => {
    assert.deepEqual(await squinted({ height: 9000, width: 1170 }), { height: 844, width: 390 });
  });
});
