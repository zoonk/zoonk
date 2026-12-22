/* oxlint-disable no-await-in-loop -- Each worker draws one frame at a time on its own page. */
/**
 * Renders a cut of a film: every frame drawn in a browser, several pages at once, then one video.
 *
 *   node film/render.mts --film zoonk-2 --lang en --cut wide --assets <folder> --out <file.mp4>
 *     [--audio <mix.wav>] [--draft] [--from ada] [--to exam]
 *
 * With `--still` it saves pictures instead, one per beat listed, named by shot or by a still's name:
 *
 *   node film/render.mts … --out <folder> --still socrates:0,2.5 --still cover:0 [--scale 1]
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { type Page, chromium } from "@playwright/test";
import { z } from "zod";
import { drawFrame, openStage } from "./page.mts";
import { type Film, type Lang, type Moment, SIZES, type Shot } from "./stage.mts";

const FRAME_DIGITS = 5;
const SECONDS_PER_MINUTE = 60;
const JPEG_QUALITY = 97;
/** Device pixels for each of the stage's own: 4K wide, 1080 × 1920 tall. */
const SCALES = { tall: 1, wide: 2 } as const;
const DRAFT_SCALE = 0.5;
/** FFmpeg's own encoder pushes hard drum hits 3 dB over the mix, into clipping. Apple's doesn't. */
const AAC = process.platform === "darwin" ? "aac_at" : "aac";

const { values } = parseArgs({
  options: {
    assets: { type: "string" },
    audio: { type: "string" },
    cut: { default: "wide", type: "string" },
    draft: { default: false, type: "boolean" },
    film: { type: "string" },
    from: { type: "string" },
    lang: { default: "en", type: "string" },
    out: { type: "string" },
    scale: { type: "string" },
    still: { multiple: true, type: "string" },
    to: { type: "string" },
    workers: { default: "6", type: "string" },
  },
});

if (!values.film || !values.assets || !values.out) {
  throw new TypeError(
    "Usage: node film/render.mts --film <name> --assets <folder> --out <file.mp4>",
  );
}

const cut = z.enum(["wide", "tall"]).parse(values.cut);
const lang = z.enum(["en", "pt"]).parse(values.lang) satisfies Lang;
const assets = resolve(values.assets);
const out = resolve(values.out);
const file = join(import.meta.dirname, "films", values.film, "film.mts");

const { film } = z
  .object({ film: z.custom<Film>((value) => value instanceof Object) })
  .parse(await import(pathToFileURL(file).href));

const perBeat = (film.fps * SECONDS_PER_MINUTE) / film.bpm;
const size = SIZES[cut];

if (!Number.isInteger(perBeat)) {
  throw new TypeError(`${film.fps} fps doesn't fit ${film.bpm} BPM evenly, so cuts would drift.`);
}

const moment = (beat: number): Moment => ({
  asset: (name) => pathToFileURL(join(assets, lang, extname(name) ? name : `${name}.png`)).href,
  beat,
  lang,
  pick: (wide, tall) => (cut === "wide" ? wide : tall),
  ...size,
});

function run(command: string, args: string[]) {
  return new Promise<void>((done, fail) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "inherit"] });
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done() : fail(new Error(`${command} failed`))));
  });
}

function named(shots: Shot[], name: string) {
  const index = shots.findIndex((shot) => shot.name === name);

  if (index === -1) {
    throw new Error(`No shot named ${name}. Shots: ${shots.map((shot) => shot.name).join(", ")}`);
  }

  return index;
}

/**
 * Draws with a Chrome of its own. Several pages in one Chrome share its painting, and under load a 4K
 * frame now and then came out with tiles missing and no error.
 */
async function onStage(scale: number, work: (page: Page) => Promise<void>) {
  const browser = await chromium.launch({
    args: [
      "--allow-file-access-from-files",
      "--force-color-profile=srgb",
      // A frame is handed over only once all of it is painted.
      "--run-all-compositor-stages-before-draw",
    ],
  });

  try {
    await work(await openStage(browser, cut, scale, film.paper));
  } finally {
    await browser.close();
  }
}

async function saveStills(wanted: string[]) {
  const shots = [...film.shots, ...(film.stills ?? [])];

  const jobs = wanted.flatMap((entry) => {
    const [name = "", beats = "0"] = entry.split(":");
    const shot = shots[named(shots, name)];
    return beats.split(",").map((beat) => ({ beat: Number(beat), shot }));
  });

  await mkdir(out, { recursive: true });

  await Promise.all(
    Array.from({ length: Math.min(jobs.length, Number(values.workers)) }, () =>
      onStage(Number(values.scale ?? 1), async (page) => {
        for (let job = jobs.shift(); job?.shot; job = jobs.shift()) {
          await drawFrame(page, job.shot.draw(moment(job.beat)));
          await page.screenshot({ path: join(out, `${job.shot.name}-${job.beat}.png`) });
        }
      }),
    ),
  );
}

const beatsOf = (shots: Shot[]) => shots.reduce((sum, { beats }) => sum + beats, 0);

/** The chosen shots, and where they start and how long they last, in seconds. */
function chosen() {
  const first = values.from ? named(film.shots, values.from) : 0;
  const last = values.to ? named(film.shots, values.to) : film.shots.length - 1;
  const shots = film.shots.slice(first, last + 1);
  const seconds = (beats: number) => (beats * SECONDS_PER_MINUTE) / film.bpm;

  return {
    length: seconds(beatsOf(shots)),
    shots,
    start: seconds(beatsOf(film.shots.slice(0, first))),
  };
}

/** Every frame of the chosen shots, as the shot it belongs to and the beat it falls on. */
const timeline = () =>
  chosen().shots.flatMap((shot) =>
    Array.from({ length: shot.beats * perBeat }, (_, index) => ({ beat: index / perBeat, shot })),
  );

async function drawFrames(folder: string) {
  const frames = timeline();
  const workers = Number(values.workers);
  const share = Math.ceil(frames.length / workers);

  await Promise.all(
    Array.from({ length: workers }, (_, worker) =>
      onStage(values.draft ? DRAFT_SCALE : SCALES[cut], async (page) => {
        // Neighbors go to one page, so it only moves what the last frame already drew.
        for (const [offset, { beat, shot }] of frames
          .slice(worker * share, (worker + 1) * share)
          .entries()) {
          const name = String(worker * share + offset).padStart(FRAME_DIGITS, "0");
          await drawFrame(page, shot.draw(moment(beat)));

          await page.screenshot({
            path: join(folder, `${name}.jpg`),
            quality: JPEG_QUALITY,
            type: "jpeg",
          });
        }
      }),
    ),
  );
}

const words = (text: string) => text.split(" ");

async function encode(folder: string) {
  const { length, start } = chosen();

  const sound = values.audio
    ? [
        ...words(`-ss ${start} -t ${length} -i`),
        resolve(values.audio),
        ...words(`-map 0:v -map 1:a -c:a ${AAC} -b:a 320k -ar 48000`),
      ]
    : [];

  await run("ffmpeg", [
    ...words(`-y -v error -framerate ${film.fps} -i`),
    join(folder, "%05d.jpg"),
    ...sound,
    ...words("-vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"),
    ...words(
      `-c:v libx264 -profile:v high ${values.draft ? "-preset veryfast -crf 22" : "-preset slow -crf 15"}`,
    ),
    ...words(`-g ${film.fps / 2} -bf 2 -flags +cgop`),
    ...words("-color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart"),
    out,
  ]);
}

const started = Date.now();

if (values.still) {
  await saveStills(values.still);
} else {
  // The frames sit beside the film, where there's room for a 4K cut, and go once it's encoded.
  const folder = await mkdtemp(`${out}.frames-`);

  try {
    await drawFrames(folder);
    await encode(folder);
  } finally {
    await rm(folder, { force: true, recursive: true });
  }

  await stat(out);
}

process.stdout.write(`${out} · ${Math.round((Date.now() - started) / 1000)} s\n`);
