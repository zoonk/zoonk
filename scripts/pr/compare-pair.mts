/* oxlint-disable no-console -- This CLI prints where the pictures went and the panel to paste. */
import { basename, dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { checkAppFrame } from "./app-frame.mts";
import { compareShots, describeChange } from "./compare.mts";
import { writePairPictures } from "./focus.mts";
import { displayPath, fileName, pairPanel } from "./media.mts";
import { guessScale } from "./places.mts";

const repository = resolve(import.meta.dirname, "../..");

/** `plan-after.png` is "plan" and `today/after.png` is "today", so pairs in one folder don't overwrite each other. */
function pairName(after: string): string {
  const words = fileName(basename(after, extname(after))).split("-");
  const own = words.filter((word) => word !== "after").join("-");

  return own || fileName(basename(dirname(after))) || "pair";
}

const USAGE = `Usage: pnpm pr:compare <before.png> <after.png> [--device-screenshot] [--name <name>]
  [--scale <n>] [--out <dir>]

For an Apple or Android pair: finds the places that changed, writes a sheet of them zoomed before
beside after, and copies of both shots with those places outlined, then prints a panel for the PR
body. pr:capture does this for the web's pairs.

Each picture must be the app's screen as a learner gets it, on its route with the app's frame: a
layout capture beside it (alignment.json or <name>.json) that says frame "app" and holds the
picture's hash. Apple's running-app capture and Android's renders inside AppShell write one; a
screen a test renders on its own is refused.

  --device-screenshot  both pictures are agent-device screenshots, which nothing measures; the
                       panel says so, and the phone's own status bar isn't compared
  --name <name>        names the files: by default the after picture's name without "after", or
                       its folder's name when nothing else is left, so today/after.png makes "today"
  --scale <n>          device pixels per point or dp, rounded to a whole number: 3 for a portrait
                       shot and 2 otherwise by default
  --out <dir>          tmp/pr-media/pairs by default`;

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        "device-screenshot": { default: false, type: "boolean" },
        help: { default: false, short: "h", type: "boolean" },
        name: { type: "string" },
        out: { default: join(repository, "tmp/pr-media/pairs"), type: "string" },
        scale: { type: "string" },
      },
    });
  } catch (error) {
    throw new Error(`${String(error)}\n\n${USAGE}`, { cause: error });
  }
}

async function comparePair({ positionals, values }: ReturnType<typeof readArguments>) {
  const [before, after] = positionals.map((path) => resolve(path));

  if (!before || !after || positionals.length !== 2) {
    throw new Error(`Name a before picture and an after picture.\n\n${USAGE}`);
  }

  const deviceScreenshot = values["device-screenshot"];
  await checkAppFrame(before, { deviceScreenshot });
  await checkAppFrame(after, { deviceScreenshot });

  const name = values.name ? fileName(values.name) : pairName(after);
  const { height, width } = await sharp(after).metadata();
  const scale = values.scale ? Math.round(Number(values.scale)) : guessScale({ height, width });

  if (!Number.isFinite(scale) || scale < 1) {
    throw new Error(`--scale takes a number of device pixels per point, such as 2 or 3.`);
  }

  const change = await compareShots({ after, before, deviceScreenshot, scale });

  if (!change.box) {
    console.log(`${name}: nothing changed${deviceScreenshot ? " outside the status bar" : ""}`);
    return;
  }

  console.log(describeChange({ change, row: name }));

  const pictures = await writePairPictures({
    after,
    before,
    out: resolve(values.out),
    places: change.places,
    scale,
    stem: name,
  });

  console.log(
    [
      "",
      ...pairPanel({
        after: displayPath(pictures?.after ?? after),
        before: displayPath(pictures?.before ?? before),
        focus: pictures && displayPath(pictures.focus),
        label: name,
        note: deviceScreenshot ? "Device screenshots: nothing measured their layout." : undefined,
      }),
    ].join("\n"),
  );
}

const parsed = readArguments();

if (parsed.values.help) {
  console.log(USAGE);
} else {
  try {
    await comparePair(parsed);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
