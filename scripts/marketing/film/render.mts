/* oxlint-disable no-await-in-loop -- Each worker renders one shot at a time. */
/**
 * Renders a cut of the film: every shot in its own Blender, a few at once, then one video.
 *
 *   node film/render.mts --lang en --cut wide --assets <folder> --out <file.mp4> [--audio <mix.wav>]
 *     [--draft] [--shots knock,play] [--workers 3] [--fresh]
 *
 * Frames stay in `<file>.frames`, so a stopped render continues. `--shots` renders those shots again
 * and keeps the rest. After a change to `cut.json`, start over with `--fresh`.
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

const BLENDER =
  process.env.BLENDER ??
  (process.platform === "darwin" ? "/Applications/Blender.app/Contents/MacOS/Blender" : "blender");

const FPS = 60;
/** How much of a failed command's output its error shows. */
const ERROR_TAIL = 3000;
const FILM = join(import.meta.dirname, "film.py");

/** A long shot is split, so no worker is left rendering alone at the end. */
const FRAMES_PER_JOB = 120;

/** What each cut is delivered at. Both render from a 4K scene. */
const SIZES = { tall: { scale: "50" }, wide: { scale: "100" } } as const;
const DRAFT = { samples: "8", scale: "25" };
const FINAL_SAMPLES = "24";

const { values } = parseArgs({
  options: {
    assets: { type: "string" },
    audio: { type: "string" },
    cut: { default: "wide", type: "string" },
    draft: { default: false, type: "boolean" },
    fresh: { default: false, type: "boolean" },
    lang: { default: "en", type: "string" },
    out: { type: "string" },
    shots: { type: "string" },
    workers: { default: "3", type: "string" },
  },
});

if (!values.assets || !values.out || (values.cut !== "wide" && values.cut !== "tall")) {
  throw new Error("Usage: node film/render.mts --assets <folder> --out <file.mp4> --cut wide|tall");
}

const { cut } = values;
const assets = resolve(values.assets);
const out = resolve(values.out);
const frames = `${out}.frames`;

function run(command: string, args: string[]) {
  return new Promise<string>((done, fail) => {
    const child = spawn(command, args);
    let text = "";
    child.stdout.on("data", (chunk) => (text += chunk));
    child.stderr.on("data", (chunk) => (text += chunk));

    child.on("close", (code) =>
      code === 0 ? done(text) : fail(new Error(`${command} failed\n${text.slice(-ERROR_TAIL)}`)),
    );
  });
}

const blender = (args: string[]) =>
  run(BLENDER, ["-b", "-noaudio", "--python-exit-code", "1", "-P", FILM, "--", ...args]);

type Shot = { count: number; first: number; name: string };

/** The tempo in `kit/stage.py`. A cut rounds to the frame nearest its beat. */
const BPM = 128;
const FRAMES_PER_BEAT = (FPS * 60) / BPM;

const cuts = z
  .array(z.tuple([z.string(), z.number()]))
  .parse(JSON.parse(await readFile(join(import.meta.dirname, "cut.json"), "utf8")));

const timeline = cuts.map(([name, beats], index): Shot => {
  const start = cuts.slice(0, index).reduce((sum, [, before]) => sum + before, 0);
  const first = Math.round(start * FRAMES_PER_BEAT);
  return { count: Math.round((start + beats) * FRAMES_PER_BEAT) - first, first, name };
});

const total = timeline.reduce((sum, shot) => sum + shot.count, 0);
const FRAME_DIGITS = 5;
const only = values.shots?.split(",");
const unknown = only?.filter((name) => !timeline.some((shot) => shot.name === name)) ?? [];

if (unknown.length > 0) {
  throw new Error(
    `No shot named ${unknown.join(", ")}. Shots: ${cuts.map(([name]) => name).join(", ")}`,
  );
}

if (only && values.fresh) {
  throw new Error("--fresh drops every frame and --shots keeps the rest: use one of them.");
}

const file = (frame: number) => `${String(frame).padStart(FRAME_DIGITS, "0")}.png`;

if (values.fresh) {
  await rm(frames, { force: true, recursive: true });
}

const { samples, scale } = values.draft
  ? DRAFT
  : { samples: FINAL_SAMPLES, scale: SIZES[cut].scale };

/** What the kept frames are of. Frames of another cut, language or size would end up in this one. */
const identity = JSON.stringify({ cut, cuts, lang: values.lang, samples, scale });
const label = join(frames, "frames.json");
const kept = await readFile(label, "utf8").catch(() => null);

if (kept !== null && kept !== identity) {
  throw new Error(`${frames} holds another render. Pass --fresh to replace it, or another --out.`);
}

await mkdir(frames, { recursive: true });
await writeFile(label, identity);

if (only) {
  const stale = timeline
    .filter((shot) => only.includes(shot.name))
    .flatMap((shot) => Array.from({ length: shot.count }, (_, index) => file(shot.first + index)));

  await Promise.all(stale.map((name) => rm(join(frames, name), { force: true })));
}

const jobs = timeline
  .filter((shot) => !only || only.includes(shot.name))
  .flatMap((shot) => {
    const parts = Math.ceil(shot.count / FRAMES_PER_JOB);
    return Array.from({ length: parts }, (_, part) => ({ part: `${part}/${parts}`, shot }));
  })
  .toSorted((a, b) => b.shot.count - a.shot.count);

const started = Date.now();
let finished = 0;

await Promise.all(
  Array.from({ length: Number(values.workers) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const where = ["--lang", values.lang, "--cut", cut, "--assets", assets, "--out", frames];
      const what = ["--shot", job.shot.name, "--part", job.part];
      await blender([...where, ...what, "--samples", samples, "--scale", scale]);
      finished += 1;

      process.stdout.write(
        `${job.shot.name} ${job.part} · ${finished} jobs · ${Math.round((Date.now() - started) / 1000)} s\n`,
      );
    }
  }),
);

const files = await readdir(frames);
const made = files.filter((name) => name.endsWith(".png")).length;

if (made !== total) {
  throw new Error(`${made} of ${total} frames in ${frames}. Render the missing shots.`);
}

const words = (text: string) => text.split(" ");

const sound = values.audio
  ? ["-i", resolve(values.audio), ...words("-map 0:v -map 1:a -c:a aac -b:a 320k -ar 48000")]
  : [];

await run("ffmpeg", [
  ...words(`-y -v error -framerate ${FPS} -i`),
  join(frames, "%05d.png"),
  ...sound,
  ...words("-vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"),
  ...words(
    `-c:v libx264 -profile:v high ${values.draft ? "-preset veryfast -crf 22" : "-preset slow -crf 15"}`,
  ),
  ...words(`-g ${FPS / 2} -bf 2 -flags +cgop`),
  ...words("-color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart"),
  out,
]);

process.stdout.write(`${out} · ${Math.round((Date.now() - started) / 1000)} s\n`);
