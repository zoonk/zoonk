/* oxlint-disable no-console -- This CLI prints what the check found and what to do next. */
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { adoptRenders } from "./adopt.mts";
import { checkBody } from "./body-check.mts";
import { deviceSection, readDeviceShots } from "./device-section.mts";
import { deviceBridge, takeDevicePicture } from "./device.mts";
import { closedSection, resolveFinding } from "./findings.mts";
import { findManifests, manifestsAbove } from "./locate.mts";
import { USAGE } from "./media-usage.mts";
import {
  type FindingState,
  MANIFEST,
  NATIVE_PLATFORMS,
  PLATFORMS,
  SIDES,
  SKETCHES,
  deviceLine,
  displayPath,
  pathWithin,
  readManifest,
  registerItems,
} from "./media.mts";
import { resolveCommit, sha256File } from "./provenance.mts";
import { readAnswers, recordReads } from "./read.mts";
import { formatCheck } from "./report.mts";
import { readFolder } from "./retake-answers.mts";
import { writeSection } from "./section.mts";
import { recordSketch } from "./sketches.mts";
import { writeReadingSheet } from "./tiles.mts";

const repository = resolve(import.meta.dirname, "../..");
const CAPTURE = join(repository, "tmp/pr-media");
const REGISTERED = join(CAPTURE, "registered");

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        "agent-device": { type: "string" },
        by: { type: "string" },
        device: { type: "string" },
        exception: { type: "string" },
        findings: { type: "string" },
        fixed: { type: "string" },
        gone: { default: [], multiple: true, type: "string" },
        help: { default: false, short: "h", type: "boolean" },
        issue: { type: "string" },
        manifests: { default: [], multiple: true, type: "string" },
        name: { type: "string" },
        "not-a-fault": { type: "string" },
        platform: { type: "string" },
        root: { type: "string" },
        scan: { type: "string" },
        source: { type: "string" },
        still: { default: [], multiple: true, type: "string" },
        to: { type: "string" },
      },
    });
  } catch (error) {
    throw new Error(`${String(error)}\n\n${USAGE}`, { cause: error });
  }
}

type Arguments = ReturnType<typeof readArguments>;

function fail(message: string): never {
  throw new Error(`${message}\n\n${USAGE}`);
}

function failWith(error: unknown): never {
  fail(error instanceof Error ? error.message : String(error));
}

async function check({ positionals: [body], values }: Arguments) {
  if (!body) {
    fail("Name the PR body file to check.");
  }

  const root = resolve(values.root ?? dirname(body));
  const markdown = await readFile(body, "utf8");

  const result = await checkBody({ folders: values.manifests, markdown, repository, root });

  console.log(formatCheck(result, root));
  return result.problems.length === 0;
}

async function refreshSection(root: string): Promise<boolean> {
  if (!SIDES.some((side) => existsSync(join(root, side, MANIFEST)))) {
    return true;
  }

  const { report, written } = await writeSection({ out: root, repository });
  console.log(report);
  return written;
}

async function recordRead({ positionals, values }: Arguments) {
  const by = values.by ?? "";
  const root = resolve(readFolder(positionals) ?? CAPTURE);

  const { findings, gone, scan, still } = values;
  const { entries, scans } = await readAnswers({ findings, scan }).catch(failWith);
  const reading = { answers: { gone, still }, by, entries, repository, root, scans };
  const { already, read } = await recordReads(reading).catch(failWith);

  console.log(
    `Recorded ${by.trim()}'s read of ${read} pictures (${already} already read), ${entries.length} findings.`,
  );

  return refreshSection(root);
}

async function resolutionOf(values: Arguments["values"]): Promise<FindingState> {
  const { fixed, issue } = values;
  const exception = values.exception?.trim();
  const reason = values["not-a-fault"]?.trim();
  const given = [exception, fixed, issue, reason].filter(Boolean);

  if (given.length !== 1 || (issue && !/^#?[1-9]\d*$/u.test(issue))) {
    fail(
      'Give one of --fixed <commit>, --issue <number>, --not-a-fault "<why>" or --exception "<who granted it>".',
    );
  }

  if (fixed) {
    return { commit: await resolveCommit({ repository, revision: fixed }), state: "fixed" };
  }

  if (issue) {
    return { issue: Number(issue.replace("#", "")), state: "issue" };
  }

  return reason
    ? { reason, state: "not-a-fault" }
    : { grantedBy: exception ?? "", state: "exception" };
}

async function recordResolution({ positionals: [id, folder], values }: Arguments) {
  if (!id) {
    fail("Name the finding to resolve.");
  }

  const state = await resolutionOf(values);
  const root = resolve(folder ?? CAPTURE);

  await resolveFinding({ id, repository, root, state }).catch(failWith);

  console.log(`${id}: ${state.state}`);
  return refreshSection(root);
}

async function printClosed({ positionals: [folder] }: Arguments) {
  console.log(await closedSection(resolve(folder ?? CAPTURE)));
  return true;
}

const VIDEO_EXTENSIONS = new Set([".mov", ".mp4", ".webm"]);

async function hashPictures(files: string[], to: string) {
  return Promise.all(
    files.map(async (file) => ({
      file: pathWithin(to, resolve(file)),
      kind: VIDEO_EXTENSIONS.has(extname(file)) ? ("video" as const) : ("shot" as const),
      sha256: await sha256File(file),
    })),
  );
}

/** A capture that recorded these bytes as an after holds them to an after's bar. */
async function capturedAsAfter(files: string[], to: string): Promise<string[]> {
  const pictures = files.map((file) => resolve(file));
  const searched = await Promise.all([findManifests(CAPTURE), findManifests(to)]);
  const folders = [...new Set([...manifestsAbove(pictures), ...searched.flat()])];

  const items = await Promise.all(
    folders.map(async (folder) => (await readManifest(folder)) ?? []),
  );

  const afters = new Set(
    items.flat().flatMap((item) => (item.side === "after" ? [item.sha256] : [])),
  );

  const hashes = await Promise.all(pictures.map(async (picture) => sha256File(picture)));
  return pictures.filter((_, index) => afters.has(hashes[index] ?? ""));
}

async function recordPending({ positionals: files, values }: Arguments) {
  const platform = NATIVE_PLATFORMS.find((name) => name === values.platform);

  if (!platform || files.length === 0) {
    fail("Give --platform android or apple, and the after pictures.");
  }

  const to = resolve(values.to ?? REGISTERED);
  await mkdir(to, { recursive: true });
  const pictures = await hashPictures(files, to);

  await registerItems(
    to,
    pictures.map((picture) => ({ ...picture, platform, side: "after" as const })),
  );

  console.log(
    `${files.length} ${platform} pictures pending in ${displayPath(join(to, MANIFEST))}.`,
  );

  return true;
}

async function recordBefore({ positionals: files, values }: Arguments) {
  const platform = PLATFORMS.find((name) => name === values.platform);
  const source = values.source ?? "";

  if (!platform || !source || files.length === 0) {
    fail(
      "Give --platform web, android or apple, --source <where they came from>, and the before pictures.",
    );
  }

  const to = resolve(values.to ?? REGISTERED);
  const afters = await capturedAsAfter(files, to);

  if (afters.length > 0) {
    fail(
      `A capture already records these as after pictures, so they can't be registered as before pictures: ${afters.map((file) => displayPath(file)).join(", ")}`,
    );
  }

  await mkdir(to, { recursive: true });
  const pictures = await hashPictures(files, to);

  await registerItems(
    to,
    pictures.map((picture) => ({ ...picture, platform, side: "before" as const, source })),
  );

  console.log(
    `${files.length} ${platform} before pictures registered in ${displayPath(join(to, MANIFEST))}.`,
  );

  return true;
}

async function sketch({ positionals: [picture, ...pictures], values }: Arguments) {
  const to = resolve(values.to ?? join(CAPTURE, SKETCHES));

  const drawn = picture ?? "";
  const { path, screens } = await recordSketch({ pictures, sketch: drawn, to }).catch(failWith);

  console.log(
    `${displayPath(path)} is the sketch of ${screens.join(", ")}: READ.md shows it to the reader, and the PR body shows it beside the screen.`,
  );

  return refreshSection(dirname(to));
}

async function adopt({ positionals: [sideName, ...renders], values }: Arguments) {
  const side = SIDES.find((name) => name === sideName);

  if (!side || renders.length === 0) {
    fail("Name a side, before or after, then the renders' <name>.json files.");
  }

  const { items, platform, to } = await adoptRenders({ renders, side, to: values.to });

  console.log(
    `${items.length} ${platform} ${side} pictures in ${displayPath(join(to, MANIFEST))}, their layout in alignment.json.`,
  );

  return true;
}

async function recordDevice({ positionals: files, values }: Arguments) {
  const platform = NATIVE_PLATFORMS.find((name) => name === values.platform);
  const deviceId = values.device?.trim();
  const name = values.name?.trim();

  if (files.length > 0) {
    fail(
      "A device picture is taken by this command from a booted simulator or emulator, never given as a file. A web page in a phone-sized browser is a web capture: take it with pnpm pr:capture.",
    );
  }

  if (!platform || !deviceId || !name) {
    fail(
      "Give --platform android or apple, --device <simulator udid or emulator serial> and --name <the shot>.",
    );
  }

  const to = resolve(values.to ?? join(CAPTURE, "device"));

  const item = await takeDevicePicture({
    bridge: deviceBridge({ command: values["agent-device"], platform }),
    deviceId,
    name,
    platform,
    repository,
    to,
  });

  console.log(
    `${item.file} in ${displayPath(join(to, MANIFEST))}: ${deviceLine(item)}. Paste what pnpm pr:media device-section ${displayPath(join(to, item.file))} prints into the PR body, naming every device picture in the order it shows them.`,
  );

  return true;
}

async function printDeviceSection({ positionals: links }: Arguments) {
  if (links.length === 0) {
    fail("Name the device pictures, in the order the PR body shows them.");
  }

  console.log(deviceSection(await readDeviceShots(links)));
  return true;
}

async function tiles({ positionals: [folder] }: Arguments) {
  const root = resolve(folder ?? CAPTURE);
  const sheet = join(root, "read");
  const { count, path, third, unsketched } = await writeReadingSheet({ root, sheet });

  console.log(`${count} pictures to read: ${displayPath(path)}`);

  if (unsketched.length > 0) {
    console.log(
      `Phone pictures with no before picture and no sketch (${unsketched.length}): ${unsketched.join(", ")}. A screen the change drew new needs its sketch before the read, so the reader sees it beside the built screen: pnpm pr:media sketch <sketch.png> <picture>...`,
    );
  }

  if (third > 0) {
    console.log(
      `${third} of them already had a fix checked that left a finding open. Don't read them a third time: step back and question the problem instead (.agents/skills/verify/references/screen-coverage.md, step 6).`,
    );
  }

  return true;
}

const COMMANDS = {
  adopt,
  before: recordBefore,
  check,
  closed: printClosed,
  device: recordDevice,
  "device-section": printDeviceSection,
  pending: recordPending,
  read: recordRead,
  resolve: recordResolution,
  sketch,
  tiles,
};

const parsed = readArguments();
const [command, ...rest] = parsed.positionals;

if (parsed.values.help || !command) {
  console.log(USAGE);
} else {
  const run = Object.entries(COMMANDS).find(([name]) => name === command)?.[1];

  if (!run) {
    fail(`Unknown command "${command}".`);
  }

  const done = await run({ ...parsed, positionals: rest }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    return false;
  });

  process.exitCode = done ? 0 : 1;
}
