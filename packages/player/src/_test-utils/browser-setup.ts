import "./browser.css";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, vi } from "vitest";
import { commands, page } from "vitest/browser";

declare module "vitest/browser" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface merges.
  interface BrowserCommands {
    serveLocalRuntimes: () => Promise<void>;
  }
}

/** The browser keeps 250 resource entries; a test reads every module fetch to tell what loaded. */
const RESOURCE_ENTRIES = 10_000;

performance.setResourceTimingBufferSize(RESOURCE_ENTRIES);

/** Vitest sizes the screen once per file, so the size a test sets would stay on for the ones after it. */
const projectViewport = { height: window.innerHeight, width: window.innerWidth };

beforeAll(async () => {
  await commands.serveLocalRuntimes();

  const fonts = await Promise.all([
    document.fonts.load('16px "Geist"'),
    document.fonts.load('16px "Geist Mono"'),
  ]);

  if (fonts.some((faces) => faces.length === 0)) {
    throw new Error("The player browser tests could not load the bundled Geist fonts.");
  }
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();

  const { height, width } = projectViewport;

  if (window.innerHeight !== height || window.innerWidth !== width) {
    await page.viewport(width, height);
  }
});
