import { type Browser, type BrowserContextOptions } from "@playwright/test";
import { type AlignmentFinding } from "./alignment-capture.mts";
import { readAlignment, webCapture } from "./alignment-probe.mts";
import { WEB_TABLE } from "./alignment-table.mts";
import { evaluateCapture } from "./alignment.mts";
import { waitForNetworkIdle, watchNetwork } from "./network-quiet.mts";
import { installPageHelpers } from "./page-helpers.mts";
import { LOAD_TIMEOUT_MS } from "./tap.mts";
import { type Scheme, VIEWPORTS, type ViewportName } from "./viewports.mts";

/**
 * Where a line breaks and what a box cuts change with the window's width, so a size stands for
 * every width from its start up to the next size's with its pointer. Touch starts at 320 px (WCAG's
 * reflow width, and a phone with its display zoomed) and ends at 1366 px, the widest tablet; keys
 * start at 1024 px, where the laptop layout does.
 */
const WIDTHS: Record<ViewportName, { before: number; from: number }> = {
  desktop: { before: 2560, from: 1920 },
  laptop: { before: 1920, from: 1024 },
  phone: { before: 820, from: 320 },
  tablet: { before: 1180, from: 820 },
  "tablet-landscape": { before: 1367, from: 1180 },
  wide: { before: 2561, from: 2560 },
};

/**
 * On the 45 pages that failed somewhere, reading every 32 px found each of the 75 faults a read
 * every 4 px found; the six sizes alone found 35.
 */
export const STEP = 32;

/** The widths many windows have that a step passes over, read exactly. */
const COMMON = {
  android: 360,
  androidLarge: 412,
  iphone: 375,
  iphoneLarge: 430,
  laptop: 1366,
  tablet: 768,
};

export function widthsOf(viewport: ViewportName): number[] {
  const { before, from } = WIDTHS[viewport];
  const own = VIEWPORTS[viewport].viewport?.width ?? from;

  const steps = Array.from(
    { length: Math.ceil((before - from) / STEP) },
    (_, at) => from + at * STEP,
  );

  const common = Object.values(COMMON).filter((width) => width >= from && width < before);
  return [...new Set([...steps, ...common, own])].toSorted((one, other) => one - other);
}

/**
 * Loads the path in a window of its own, resizes it through each size's widths without loading
 * again and judges each as that size's capture: 2,050 reads of 41 public and 40 signed-in pages
 * this way gave the verdicts of a fresh load at each width, at a fourteenth of the time. Only the
 * findings are kept, each with its width, since a capture per width would weigh more than the
 * run's whole report. The window is its own context: in a measured load's, the page never goes
 * quiet and the wait for it runs out.
 */
export async function readWidths(
  browser: Browser,
  {
    app,
    own = true,
    path,
    scheme,
    sizes,
    storageState,
    url,
  }: {
    app: string;
    /** False when a capture of each size's own width is already judged (a page run's load). */
    own?: boolean;
    path: string;
    scheme: Scheme;
    /** Sizes with one pointer: the window opens as the first and takes each one's widths. */
    sizes: ViewportName[];
    storageState?: BrowserContextOptions["storageState"];
    url: string;
  },
): Promise<AlignmentFinding[]> {
  const windows = sizes.flatMap((viewport) => {
    const size = VIEWPORTS[viewport].viewport ?? { height: 0, width: 0 };

    return widthsOf(viewport)
      .filter((width) => own || width !== size.width)
      .map((width) => ({ height: size.height, viewport, width }));
  });

  const [first] = windows;

  if (!first) {
    return [];
  }

  const context = await browser.newContext({
    ...VIEWPORTS[first.viewport],
    colorScheme: scheme,
    storageState,
  });

  const findings: AlignmentFinding[] = [];

  try {
    await context.addInitScript(installPageHelpers);
    const page = await context.newPage();
    const network = watchNetwork(page);
    const response = await page.goto(url, { timeout: LOAD_TIMEOUT_MS, waitUntil: "load" });
    await waitForNetworkIdle(page, network);

    // A mistyped path draws the not-found page, which passes: say so where the verdict is read.
    if (!response?.ok()) {
      findings.push({
        configuration: first.viewport,
        detail: `HTTP ${response?.status() ?? "no response"}`,
        level: "fail",
        message: "the page didn't answer with a page: check its path",
        piece: "page",
        rule: "load",
        scenario: null,
        screen: path,
      });
    }

    for (const { height, viewport, width } of windows) {
      // oxlint-disable-next-line no-await-in-loop -- One window, one width at a time.
      await page.setViewportSize({ height, width });

      // oxlint-disable-next-line no-await-in-loop -- The layout settles before it's read.
      await page.evaluate(
        () =>
          new Promise<void>((done) => {
            requestAnimationFrame(() => requestAnimationFrame(() => done()));
          }),
      );

      const capture = webCapture({
        app,
        // oxlint-disable-next-line no-await-in-loop -- Read at this width, before the next resize.
        page: await page.evaluate(readAlignment, WEB_TABLE),
        path,
        scheme,
        viewport,
      });

      findings.push(
        ...evaluateCapture({ ...capture, configuration: { ...capture.configuration, width } }).map(
          (item) => ({ ...item, width }),
        ),
      );
    }
  } finally {
    await context.close();
  }

  return findings;
}
