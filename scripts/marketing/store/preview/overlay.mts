/* oxlint-disable no-magic-numbers -- The approved caption and footage placement in pixels. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import sharp from "sharp";
import { MARKET_SAMPLES } from "../../../../apps/main/src/lib/public/store-markets.ts";
import { savePoses } from "../capture-art.mts";
import { saveCaptions } from "../capture-scenes.mts";
import { headline, palette, storeStyle } from "../composition.mts";
import { readCaptions } from "../words.mts";
import extra from "./captions.json" with { type: "json" };
import { type Device, type Market, type Scene, devices, layout } from "./layout.mts";

export async function artwork({
  page,
  base,
  market,
  device,
  dir,
}: {
  page: Page;
  base: string;
  market: Market;
  device: Device;
  dir: string;
}) {
  const lang = market.split("-")[0];
  await page.goto(`${base}/${lang}/demo/store#art`);
  await Promise.all([savePoses(page, dir), saveCaptions(page, dir)]);

  const additions = Object.entries(extra).find(
    ([key]) => key === (market === "pt-PT" ? market : lang),
  )?.[1];

  if (!additions) {
    throw new Error(`No preview captions for ${market}`);
  }

  const rows: Record<string, readonly (string | null)[]> = {
    ...readCaptions(dir, market),
    ...additions,
    exam: MARKET_SAMPLES[market].exam,
  };

  const { width, height, band, left, size } = devices[device];
  await page.setViewportSize({ height, width });

  return async (scene: Scene) => {
    const key = scene === "ended" ? "feedback" : scene;
    const words = rows[key];

    if (!words?.[0] || !words[1]) {
      throw new Error(`No caption for ${scene}`);
    }

    const box = layout(device, scene, market);
    const shift = Math.round((box.y - band) * 0.82);

    const poses: Partial<Record<Scene, string>> = {
      check: "cheer",
      feedback: "happy",
      tutor: "happy",
    };

    const pose = poses[key];
    const span = pose ? Math.round(band * 0.61) : 0;

    const buddy = pose
      ? `<img class="art" style="width:${span}px;right:${left}px;top:${shift + Math.round(band * 0.14)}px" src="data:image/svg+xml;base64,${readFileSync(join(dir, `${pose}.svg`), "base64")}">`
      : "";

    const title = headline(key, [words[0], words[1]], `left:${left}px;font-size:${size}px;`);

    await page.setContent(`<html lang="${lang}"><style>${storeStyle}</style><body>
    <main style="width:${width}px;height:${height}px;background:${palette(key).bg}">
      <div class="grid" style="background-size:36px 36px"></div>
      <div style="left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;border-radius:32px;box-shadow:0 20px 55px #00155526,0 3px 8px #0c1c5712"></div>
      ${title}${buddy}</main></body></html>`);

    await page.evaluate(
      async ({ limit, bandHeight, offset }) => {
        await document.fonts.ready;
        const heading = document.querySelector("h1");

        if (!heading) {
          throw new Error("Missing caption");
        }

        while (heading.offsetWidth > limit || heading.offsetHeight > bandHeight * 0.82) {
          heading.style.fontSize = `${Number(heading.style.fontSize.replace("px", "")) - 1}px`;
        }

        heading.style.top = `${offset + (bandHeight - heading.offsetHeight) / 2 - 3}px`;
      },
      { bandHeight: band, limit: width - 2 * left - span, offset: shift },
    );

    const mask = Buffer.from(
      `<svg width="${width}" height="${height}"><rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="32"/></svg>`,
    );

    const path = join(dir, `${scene}.png`);

    await sharp(await page.screenshot())
      .ensureAlpha()
      .composite([{ blend: "dest-out", input: mask }])
      .png()
      .toFile(path);

    return { box, path };
  };
}
