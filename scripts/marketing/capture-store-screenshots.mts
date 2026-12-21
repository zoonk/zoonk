/* oxlint-disable no-await-in-loop -- Keep only one locale in flight on the capture machine. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { parseArgs } from "node:util";
/* oxlint-disable no-console -- Report the number of files written by the CLI. */
import { chromium } from "@playwright/test";
import { captureArt, captureMotion } from "./store/capture-art.mts";
import { captureDemos } from "./store/capture-demos.mts";
import { captureScenes } from "./store/capture-scenes.mts";
import { galleries, saveGalleries } from "./store/galleries.mts";
import { prepareNative } from "./store/native.mts";
import { savePlus } from "./store/plus.mts";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    device: { multiple: true, type: "string" },
    frame: { multiple: true, type: "string" },
    listing: { multiple: true, type: "string" },
    locale: { multiple: true, type: "string" },
    native: { type: "string" },
    out: { type: "string" },
    store: { multiple: true, type: "string" },
  },
});

const { base, out } = values;

if (!base || !out || !isAbsolute(out)) {
  throw new Error("Pass --base <studio URL> and --out <absolute folder>");
}

const source = await mkdtemp(join(tmpdir(), "zoonk-store-"));

const jobs = galleries(source).filter(
  (job) =>
    (!values.locale ||
      values.locale.includes(job.market) ||
      values.locale.includes(job.market.split("-")[0] ?? "")) &&
    (!values.device || values.device.includes(job.canvas.id)) &&
    (!values.listing || values.listing.includes(job.listing)) &&
    (!values.store || values.store.includes(job.store)) &&
    (!values.frame || values.frame.includes(job.scene)),
);

if (jobs.length === 0) {
  throw new Error("No store pictures match those filters");
}

const browser = await chromium.launch();

try {
  const groups = Map.groupBy(jobs, (job) => job.market.split("-")[0] ?? "");
  const url = base.replace(/\/$/u, "");
  const shared = { base: url, browser, out: join(source, "art") };
  await captureArt(shared);
  await captureMotion(shared);

  if (jobs.some(({ canvas, scene }) => scene === "motion" && canvas.id !== "iphone")) {
    await captureMotion({ ...shared, wide: true });
  }

  for (const [locale, entries] of groups) {
    const markets = [...new Set(entries.map((job) => job.market))];

    const layouts = entries.some(({ canvas }) =>
      ["duo", "ipad", "tablet-7", "tablet-10", "desktop", "foldable"].includes(canvas.id),
    );

    const options = { base: url, browser, layouts, locale, out: join(source, locale) };
    await prepareNative(entries, values.native, locale, options.out);
    await captureDemos(options);
    await captureScenes({ ...options, markets });
  }

  if (!groups.has("en") && jobs.some((job) => job.scene === "header")) {
    await captureScenes({
      base: url,
      browser,
      locale: "en",
      markets: [],
      only: ["lesson"],
      out: join(source, "en"),
    });
  }

  const rendered = await saveGalleries({ browser, jobs, out });

  if (
    !values.device &&
    !values.frame &&
    !values.locale &&
    !values.listing &&
    (!values.store || values.store.includes("apple"))
  ) {
    await savePlus(out);
  }

  console.log(`${rendered} distinct renders, ${jobs.length} listing pictures in ${out}`);
} finally {
  await browser.close();
  await rm(source, { force: true, recursive: true });
}
