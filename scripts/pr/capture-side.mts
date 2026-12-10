/* oxlint-disable no-console -- Says when FFmpeg is missing, as the capture runs. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assertBrowserLaunchAllowed } from "../../packages/testing/src/browser-preflight.ts";
import { getMailboxCaptureUrl, getServiceUrl } from "../dev/config.mts";
import { launchCaptureBrowser } from "../verify/screenshot.mts";
import { signIn } from "../verify/sign-in.mts";
import { SCHEMES, VIEWPORT_NAMES, pick } from "../verify/viewports.mts";
import { readBuildInputs } from "./inputs.mts";
import { type CaptureItem, type Side } from "./media.mts";
import { capturePersonaWait } from "./persona-wait.mts";
import { readCheckoutBuild } from "./provenance.mts";
import { type Steps, type VideoFormat, captureSide, hasFfmpeg, visitPaths } from "./record.mts";
import { capturedBy } from "./redraw.mts";

export type CaptureOptions = {
  app: string;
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

/**
 * Captures one side from the server `checkout` serves (this checkout's by default, the base's for
 * `pr:prove`), with the steps and settings `options` name, into `<out>/<side>`. The build each
 * picture records is the served checkout's, so a before taken from the base names the base's build.
 */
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
}): Promise<{ baseUrl: string; items: CaptureItem[] }> {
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

  const stepsDigest = capturedBy({
    email,
    steps: stepsFile
      ? await readFile(stepsFile, "utf8")
      : JSON.stringify(wait ? { paths, wait: true } : paths),
  });

  const build = await readCheckoutBuild({ app, repository: checkout });

  const inputs =
    build.current === undefined
      ? undefined
      : await readBuildInputs({ app, build: build.current, repository: checkout });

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

  const browser = await launchCaptureBrowser();

  const items = await captureSide({
    baseUrl,
    browser,
    checkout: build,
    inputs,
    out,
    schemes: pick(options.schemes, SCHEMES, "scheme"),
    side,
    steps,
    stepsDigest,
    storageState: signedIn?.storageState,
    video,
    viewports: pick(options.viewports, VIEWPORT_NAMES, "viewport"),
  }).finally(async () => browser.close());

  return { baseUrl, items };
}
