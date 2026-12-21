import "./browser.css";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, vi } from "vitest";
import { commands } from "vitest/browser";

declare module "vitest/browser" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface merges.
  interface BrowserCommands {
    serveLocalRuntimes: () => Promise<void>;
  }
}

/** The browser keeps 250 resource entries; a test reads every module fetch to tell what loaded. */
const RESOURCE_ENTRIES = 10_000;

performance.setResourceTimingBufferSize(RESOURCE_ENTRIES);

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

/** "Today" choices are kept by date, so a test that crosses midnight would lose them mid-test. */
beforeEach(() => {
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(noon);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});
