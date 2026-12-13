import { type Page, type PageScreenshotOptions, chromium } from "@playwright/test";

/**
 * By default Chromium re-rasters only the changed part of a tile, and an icon redrawn that way can
 * come out a few levels off at its edges, depending on which repaint touched it last. Rastering
 * whole tiles makes two captures of the same build byte-identical, so a retake keeps its read.
 */
export async function launchCaptureBrowser() {
  return chromium.launch({ args: ["--disable-partial-raster"] });
}

export function screenshot(page: Page, options: Omit<PageScreenshotOptions, "animations"> = {}) {
  return page.screenshot({ ...options, animations: "disabled" });
}
