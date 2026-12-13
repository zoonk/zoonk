/* oxlint-disable no-await-in-loop -- One screen at a time: steps may change the learner's state. */
import { execFile } from "node:child_process";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { promisify } from "node:util";
import {
  type Browser,
  type BrowserContextOptions,
  type Page,
  type PageScreenshotOptions,
} from "@playwright/test";
import { type Capture } from "../verify/alignment-capture.mts";
import { readAlignment, webCapture } from "../verify/alignment-probe.mts";
import { WEB_TABLE } from "../verify/alignment-table.mts";
import { evaluateFile } from "../verify/alignment.mts";
import { openPage, waitForQuiet } from "../verify/browser.mts";
import { screenshot } from "../verify/screenshot.mts";
import { type Scheme, VIEWPORTS, type ViewportName } from "../verify/viewports.mts";
import { type Side, fileName, pathShotName } from "./media.mts";

const DEFAULT_TEXT_PX = 16;

const run = promisify(execFile);

/** What `--video` saves: MP4 when FFmpeg is installed, else Playwright's WebM as recorded. */
export type VideoFormat = "mp4" | "webm";

export async function hasFfmpeg(): Promise<boolean> {
  return run("ffmpeg", ["-version"]).then(
    () => true,
    () => false,
  );
}

/**
 * Playwright records only WebM, which Apple's native players can't open, so the video wouldn't play
 * in iPhone and iPad apps that show a PR. H.264 in MP4 plays everywhere.
 */
async function saveAsMp4(recording: string): Promise<void> {
  const webm = `${recording}.webm`;
  const h264 = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
  await run("ffmpeg", ["-v", "error", "-y", "-i", webm, "-an", ...h264, `${recording}.mp4`]);
  await rm(webm);
}

/**
 * Waits until the page stops changing, unless `settle` is false, as for a loading state.
 * `scenario` names the state shown, with the id every platform uses for it.
 */
type ShotOptions = Omit<PageScreenshotOptions, "animations" | "path" | "scale"> & {
  scenario?: string;
  settle?: boolean;
};

type Shot = (name: string, options?: ShotOptions) => Promise<void>;

/** A `--steps` module's default export, run once on each screen and scheme. */
export type Steps = (scene: {
  page: Page;
  scheme: Scheme;
  shot: Shot;
  viewport: ViewportName;
}) => Promise<void>;

export function visitPaths(paths: string[]): Steps {
  return async ({ page, shot }) => {
    for (const path of paths) {
      const response = await page.goto(path);

      if (response && !response.ok()) {
        throw new Error(
          `${path} ended at ${response.url()} with ${response.status()}: start the apps it needs, or capture an error page with --steps.`,
        );
      }

      await shot(pathShotName(path));
    }
  };
}

type Scene = {
  app: string;
  baseUrl: string;
  browser: Browser;
  side: Side;
  steps: Steps;
  storageState?: BrowserContextOptions["storageState"];
  video?: VideoFormat;
};

type Screen = { captures: Capture[]; files: string[] };

/** The browser's default text size, which a steps file may raise (`Page.setFontSizes`). */
function readTextScale(defaultTextPx: number) {
  const probe = document.createElement("div");
  probe.style.fontSize = "medium";
  document.body.append(probe);
  const size = Number(getComputedStyle(probe).fontSize.replace(/px$/u, ""));
  probe.remove();
  return size / defaultTextPx;
}

async function captureScreen({
  app,
  baseUrl,
  browser,
  folder,
  scheme,
  steps,
  storageState,
  video,
  viewport,
}: Scene & { folder: string; scheme: Scheme; viewport: ViewportName }): Promise<Screen> {
  const { context, page, traffic } = await openPage({
    actions: new Map(),
    baseUrl,
    browser,
    scheme,
    storageState,
    throttle: false,
    viewport,
  });

  const screen = posix.join(viewport, scheme);
  const files: string[] = [];
  const captures: Capture[] = [];

  if (video) {
    await page.screencast.start({
      path: join(folder, `${screen}.webm`),
      size: VIEWPORTS[viewport].viewport ?? undefined,
    });

    await page.screencast.showActions();
  }

  const shot: Shot = async (text, { scenario, settle = true, ...options }: ShotOptions = {}) => {
    const name = fileName(text);
    const file = posix.join(screen, `${name}.png`);

    if (!name || files.includes(file)) {
      throw new Error(
        `Give each shot on ${screen} its own name with letters or digits: "${text}".`,
      );
    }

    if (settle) {
      await waitForQuiet(page, traffic);
    }

    // Playwright draws the recording's pointer into screenshots too.
    if (video) {
      await page.screencast.hideActions();
    }

    await screenshot(page, { ...options, path: join(folder, file) });

    if (video) {
      await page.screencast.showActions();
    }

    // The layout of the state just shot, read before a step can change it.
    const layout = await page.evaluate(readAlignment, WEB_TABLE);
    const textScale = await page.evaluate(readTextScale, DEFAULT_TEXT_PX);
    const path = new URL(page.url()).pathname;

    captures.push({
      ...webCapture({ app, page: layout, path, scheme, textScale, viewport }),
      scenario: scenario ?? null,
    });

    files.push(file);
  };

  try {
    await steps({ page, scheme, shot, viewport });

    if (video) {
      files.push(`${screen}.${video}`);
    }
  } finally {
    if (video) {
      await page.screencast.stop();
    }

    await context.close();
  }

  if (video === "mp4") {
    await saveAsMp4(join(folder, screen));
  }

  return { captures, files };
}

/**
 * Captures into a scratch folder that replaces the side's only once every screen worked, so a
 * failed run keeps the last good capture. Each shot's layout is judged in the side's
 * `alignment.json`, the verdict this returns.
 */
export async function captureSide({
  out,
  schemes,
  viewports,
  ...scene
}: Scene & { out: string; schemes: Scheme[]; viewports: ViewportName[] }) {
  const folder = join(out, scene.side);
  const scratch = join(out, `${scene.side}.partial`);
  await rm(scratch, { force: true, recursive: true });
  await mkdir(scratch, { recursive: true });

  const files: string[] = [];
  const captures: Capture[] = [];

  for (const viewport of viewports) {
    for (const scheme of schemes) {
      const screen = await captureScreen({ ...scene, folder: scratch, scheme, viewport });
      files.push(...screen.files);
      captures.push(...screen.captures);
    }
  }

  const verdict = evaluateFile({ captures });
  const alignment = { captures, ...verdict };
  await writeFile(join(scratch, "alignment.json"), `${JSON.stringify(alignment, null, 2)}\n`);

  await rm(folder, { force: true, recursive: true });
  await rename(scratch, folder);
  return { files, verdict };
}
