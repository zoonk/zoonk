import { type Page, type PageScreenshotOptions, chromium, webkit } from "@playwright/test";

/**
 * By default Chromium re-rasters only the changed part of a tile, and an icon redrawn that way can
 * come out a few levels off at its edges, depending on which repaint touched it last. Rastering
 * whole tiles makes two captures of the same build byte-identical, so a retake keeps its read.
 */
export async function launchCaptureBrowser(browser: "chromium" | "webkit" = "chromium") {
  if (browser === "webkit") {
    return webkit.launch();
  }

  return chromium.launch({ args: ["--disable-partial-raster"] });
}

/** The most device pixels Chromium draws in one picture's side. */
const MAX_SIDE = 16_384;

/**
 * A page taller than one picture holds, such as a plan with a thousand stages, is cut at its end
 * unless the caller's own `clip` takes the part it wants.
 */
export async function screenshot(
  page: Page,
  options: Omit<PageScreenshotOptions, "animations"> = {},
) {
  const whole = options.fullPage
    ? await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        scale: window.devicePixelRatio,
        width: document.documentElement.clientWidth,
      }))
    : null;

  const height = whole && Math.floor(MAX_SIDE / whole.scale);

  return page.screenshot({
    ...(whole && height && whole.height > height
      ? { clip: { height, width: whole.width, x: 0, y: 0 } }
      : {}),
    ...options,
    animations: "disabled",
  });
}
