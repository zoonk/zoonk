/**
 * Asks a Debug build with layout capture enabled for a capture of what's on screen. The
 * app draws its window once, measures that frame and returns it as the picture, so the picture and
 * the capture are one frame of one build. Adds the capture to a capture folder's `alignment.json`
 * and the picture's item to its `capture.json`. One process writes a folder at a time: two saves
 * into one folder at once can leave a picture its records don't describe, which `pnpm pr:media
 * check` refuses ("changed since its capture"); a retake fixes it.
 *
 * node apps/apple/scripts/layout-capture.mts --udid <simulator> --scenario <id> --side before|after
 *   --out <folder> [--screen <path or name>] [--orientation portrait|landscape]
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { carryReads } from "../../../scripts/pr/carry.mts";
import { type CaptureItem } from "../../../scripts/pr/media.mts";
import { type Capture as AlignmentCapture } from "../../../scripts/verify/alignment-capture.mts";
import {
  enableLayoutCapture,
  relaunchCommand,
  requestCapture,
} from "./layout-capture-requests.mts";

type Orientation = "portrait" | "landscape";

export type Capture = {
  version: 1 | 2;
  measuredRules?: AlignmentCapture["measuredRules"];
  notMeasurable?: AlignmentCapture["notMeasurable"];
  platform: "apple";
  unit: "pt";
  elements: unknown[];
  scenario: string;
  screen: string;
  side?: string;
  configuration: Record<string, unknown> & { size: string; width: number; height: number };
  orientation?: Orientation | "unknown";
  scale: number;
  build: { commit: string; dirty?: boolean; changesDigest?: string };
  picture: { file: string; sha256: string; pixels?: number[] };
  measured?: { parts: number; notMeasured: number };
};

/**
 * One capture per picture. Capturing the same shot again (scenario, side, screen and configuration)
 * replaces it; a capture that would take another shot's picture file is refused, so no picture is
 * left described by another frame's measurement.
 */
export function mergeCapture(captures: Capture[], capture: Capture): Capture[] {
  const same = captures.find((existing) => existing.picture.file === capture.picture.file);

  if (
    same &&
    (same.screen !== capture.screen ||
      (same.orientation && capture.orientation && same.orientation !== capture.orientation) ||
      JSON.stringify(same.configuration) !== JSON.stringify(capture.configuration))
  ) {
    throw new Error(
      `${capture.picture.file} already holds another screen or configuration (${same.screen}); give this one another --scenario or --out.`,
    );
  }

  return [...captures.filter((existing) => existing !== same), capture];
}

const sha256 = async (file: string) =>
  createHash("sha256")
    .update(await readFile(file))
    .digest("hex");

async function main() {
  const { values } = parseArgs({
    options: {
      enable: { type: "boolean" },
      orientation: { type: "string" },
      out: { type: "string" },
      scenario: { type: "string" },
      screen: { type: "string" },
      side: { type: "string" },
      udid: { type: "string" },
    },
  });

  const { enable, orientation, out, scenario, side, udid } = values;

  if (orientation !== undefined && orientation !== "portrait" && orientation !== "landscape") {
    throw new Error("Use --orientation portrait or --orientation landscape.");
  }

  if (udid && enable) {
    await enableLayoutCapture(udid);

    process.stdout.write(
      `Layout capture enabled for future Debug launches. Relaunch: ${relaunchCommand(udid)}\n`,
    );

    return;
  }

  if (!udid || !scenario || !out || (side !== "before" && side !== "after")) {
    throw new Error(
      "Usage: layout-capture.mts --udid <simulator> --enable\n       layout-capture.mts --udid <simulator> --scenario <id> --side before|after --out <folder> [--screen <name>] [--orientation portrait|landscape]",
    );
  }

  const folder = await enableLayoutCapture(udid);

  const answered = await requestCapture({
    folder,
    scenario,
    screen: values.screen ?? scenario,
    udid,
  });

  if (isJsonObject(answered) && typeof answered.error === "string") {
    throw new Error(`The app couldn't capture the screen: ${answered.error}`);
  }

  const answer = parseCapture(answered);

  const capture = await saveCapture({
    answer,
    orientation,
    out,
    picture: path.join(folder, answer.picture.file),
    scenario,
    side,
  });

  const { measured } = capture;
  const dirty = capture.build.dirty ? ", uncommitted changes" : "";

  process.stdout.write(
    `${scenario} (${side}): ${measured?.parts ?? 0} parts measured, ${measured?.notMeasured ?? 0} not measured; build ${capture.build.commit.slice(0, 10)}${dirty}\n`,
  );
}

/** What the app answered, checked before anything counts it or lands in a capture folder. */
const missing = (what: string) => new Error(`The app's answer isn't a capture: ${what}.`);

function hasValidOrientation(value: unknown): boolean {
  return (
    value === undefined || value === "portrait" || value === "landscape" || value === "unknown"
  );
}

export function parseCapture(value: unknown): Capture {
  if (!isJsonObject(value)) {
    throw missing("not an object");
  }

  const {
    build,
    configuration,
    elements,
    orientation,
    picture,
    platform,
    scale,
    scenario,
    screen,
  } = value;

  if ((value.version !== 1 && value.version !== 2) || platform !== "apple" || value.unit !== "pt") {
    throw missing("its version, platform or unit isn't 1 or 2, apple and pt");
  }

  if (!Array.isArray(elements) || typeof scenario !== "string" || typeof screen !== "string") {
    throw missing("no elements, scenario or screen");
  }

  if (!hasValidOrientation(orientation)) {
    throw missing("invalid orientation");
  }

  if (
    !isJsonObject(configuration) ||
    typeof configuration.size !== "string" ||
    typeof configuration.width !== "number" ||
    typeof configuration.height !== "number" ||
    typeof scale !== "number"
  ) {
    throw missing("no configuration or scale");
  }

  if (
    !isJsonObject(build) ||
    typeof build.commit !== "string" ||
    !isJsonObject(picture) ||
    typeof picture.file !== "string" ||
    typeof picture.sha256 !== "string"
  ) {
    throw missing("no build or picture");
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its fields are checked above.
  return value as Capture;
}

function checkOrientation(capture: Capture, requested?: Orientation) {
  if (!requested || capture.orientation === requested) {
    return;
  }

  if (!capture.orientation) {
    throw new Error(
      "This Debug build doesn't record its app window orientation. Rebuild and reinstall it, then capture again.",
    );
  }

  throw new Error(
    `The app window reported ${capture.orientation}, but this capture asks for ${requested}. Set Device > Orientation in Xcode's Device Hub, wait for the app to lay out, then capture again.`,
  );
}

/** A capture folder's file, or `empty` when there's none; one that isn't its shape is refused. */
async function readFolderFile<T>(file: string, empty: T, isShape: (value: unknown) => boolean) {
  if (!existsSync(file)) {
    return empty;
  }

  const value: unknown = JSON.parse(await readFile(file, "utf8"));

  if (!isShape(value)) {
    throw new Error(`${file} isn't a capture folder's; move it aside or pick another --out.`);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its shape is checked above.
  return value as T;
}

/**
 * Adds the app's answer and its picture to a capture folder. Everything is checked and both files
 * are built first (the answer, the folder's files and their entries, the merge, the picture's hash
 * on a staged copy); only then is the picture moved in and the files written, so a refused capture
 * leaves the folder as it was.
 */
export async function saveCapture({
  answer,
  orientation,
  out,
  picture,
  scenario,
  side,
}: {
  answer: unknown;
  orientation?: Orientation;
  out: string;
  picture: string;
  scenario: string;
  side: string;
}): Promise<Capture> {
  const checked = parseCapture(answer);
  checkOrientation(checked, orientation);

  const file = `${scenario}.${side}.png`;
  const capture: Capture = { ...checked, picture: { ...checked.picture, file }, side };

  const alignmentFile = path.join(out, "alignment.json");
  const manifestFile = path.join(out, "capture.json");

  // The merge reads each capture's picture, screen and configuration, and each record's file.
  const alignment = await readFolderFile<{ captures: Capture[] }>(
    alignmentFile,
    { captures: [] },
    (value) =>
      isJsonObject(value) &&
      Array.isArray(value.captures) &&
      value.captures.every(
        (existing) =>
          isJsonObject(existing) &&
          isJsonObject(existing.picture) &&
          typeof existing.picture.file === "string" &&
          typeof existing.screen === "string" &&
          isJsonObject(existing.configuration),
      ),
  );

  const manifest = await readFolderFile<Record<string, unknown>[]>(
    manifestFile,
    [],
    (value) =>
      Array.isArray(value) &&
      value.every((existing) => isJsonObject(existing) && typeof existing.file === "string"),
  );

  alignment.captures = mergeCapture(alignment.captures, capture);
  const alignmentText = `${JSON.stringify(alignment, null, 2)}\n`;
  await mkdir(out, { recursive: true });

  // A save stopped before it moved its picture in left its staged copy behind, named by its process.
  const stagedName = new RegExp(`^\\.${RegExp.escape(file)}\\.(\\d+)\\.staged$`, "u");

  const names = await readdir(out);

  const left = names.filter((name) => {
    const pid = stagedName.exec(name)?.[1];
    return pid !== undefined && !isRunning(Number(pid));
  });

  await Promise.all(left.map(async (name) => rm(path.join(out, name), { force: true })));

  // The picture is the app's own drawing of the frame it measured; its hash proves it is that one.
  const staged = path.join(out, `.${file}.${process.pid}.staged`);
  let manifestText = "";

  try {
    await copyFile(picture, staged);

    if ((await sha256(staged)) !== checked.picture.sha256) {
      throw new Error(`${file} isn't the frame the capture measured; capture it again.`);
    }

    // While the earlier picture is still here: a retake keeps its read, or it and its picture.
    const items = await carryReads({
      folder: out,
      items: asItems([manifestItem(capture)]),
      now: () => staged,
      previous: asItems(manifest.filter((existing) => existing.file === file)),
      previousFolder: out,
    });

    const kept = manifest.filter((existing) => existing.file !== file);
    manifestText = `${JSON.stringify([...kept, ...items], null, 2)}\n`;
    await rename(staged, path.join(out, file));
  } finally {
    await rm(staged, { force: true });
  }

  await writeFile(alignmentFile, alignmentText);
  await writeFile(manifestFile, manifestText);

  return capture;
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Running, but another user's.
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

/** The folder's records, typed as `pr:media` reads them: only `pr:media` writes their reads. */
function asItems(records: object[]): CaptureItem[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
  return records as CaptureItem[];
}

/** The picture's record in the folder's `capture.json`. */
function manifestItem({ build, configuration, picture, scale, scenario, screen, side }: Capture) {
  return {
    build,
    file: picture.file,
    kind: "shot",
    locale: configuration.locale,
    name: scenario,
    platform: "apple",
    pointer: configuration.pointer,
    scale,
    scenario,
    scheme: configuration.scheme,
    screen,
    sha256: picture.sha256,
    side,
    viewport: `${configuration.size} ${configuration.width}×${configuration.height}`,
  };
}

if (import.meta.main) {
  await main();
}
