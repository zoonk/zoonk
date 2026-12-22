/* oxlint-disable no-console -- Says when FFmpeg is missing, as the capture runs. */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assertBrowserLaunchAllowed } from "../../packages/testing/src/browser-preflight.ts";
import { getMailboxCaptureUrl, getServiceUrl } from "../dev/config.mts";
import { launchCaptureBrowser } from "../verify/screenshot.mts";
import { signIn } from "../verify/sign-in.mts";
import { SCHEMES, VIEWPORT_NAMES, pick } from "../verify/viewports.mts";
import { type Side } from "./media.mts";
import { capturePersonaWait } from "./persona-wait.mts";
import { type Steps, type VideoFormat, captureSide, hasFfmpeg, visitPaths } from "./record.mts";

export type CaptureOptions = {
  app: string;
  browser?: string;
  email?: string;
  paths: string[];
  schemes: string;
  steps?: string;
  url?: string;
  video: boolean;
  viewports: string;
  wait: boolean;
};

async function readSteps(file: string): Promise<Steps> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Checked below.
  const imported = (await import(pathToFileURL(resolve(file)).href)) as { default?: unknown };

  if (typeof imported.default !== "function") {
    throw new TypeError(`${file} must export a default async function ({ page, shot }).`);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The agent's own steps module.
  return imported.default as Steps;
}

async function videoFormat(): Promise<VideoFormat> {
  if (await hasFfmpeg()) {
    return "mp4";
  }

  console.warn(
    "FFmpeg isn't installed, so each video stays WebM, which iPhone and iPad apps can't play. Install it (on macOS: brew install ffmpeg) to save MP4.",
  );

  return "webm";
}

export async function captureFrom({
  checkout,
  options,
  out,
  side,
}: {
  checkout: string;
  options: CaptureOptions;
  out: string;
  side: Side;
}) {
  const { app, email, paths, steps: stepsFile, wait } = options;
  const [path] = paths;

  if (wait && (!path || paths.length !== 1 || !email || app !== "main")) {
    throw new Error("--wait needs Main, --email and a single path from dev:persona.");
  }

  assertBrowserLaunchAllowed();

  const video = options.video ? await videoFormat() : undefined;
  const baseUrl = options.url ?? getServiceUrl({ currentDirectory: checkout, serviceName: app });
  const visit = wait && path ? capturePersonaWait(path) : visitPaths(paths);
  const steps = stepsFile ? await readSteps(stepsFile) : visit;

  const signedIn = email
    ? await signIn({
        app,
        baseUrl,
        email,
        mailboxUrl: getMailboxCaptureUrl(
          getServiceUrl({ currentDirectory: checkout, serviceName: "mailbox" }),
        ),
      })
    : undefined;

  const browser = await launchCaptureBrowser(options.browser === "webkit" ? "webkit" : "chromium");

  const captured = await captureSide({
    app,
    baseUrl,
    browser,
    out,
    schemes: pick(options.schemes, SCHEMES, "scheme"),
    side,
    steps,
    storageState: signedIn?.storageState,
    video,
    viewports: pick(options.viewports, VIEWPORT_NAMES, "viewport"),
  }).finally(async () => browser.close());

  return { baseUrl, ...captured };
}
