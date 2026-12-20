/* oxlint-disable no-magic-numbers -- FFmpeg time base, encoder settings and source dimensions. */
/* oxlint-disable no-await-in-loop -- Render each shot on one Chromium page, one film at a time. */
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { z } from "zod";
import { STORE_MARKETS } from "../../../../apps/main/src/lib/public/store-frames.ts";
import { devices, films, marketSchema } from "./layout.mts";
import { artwork } from "./overlay.mts";

const run = promisify(execFile);
const [base, input, out] = process.argv.slice(2);

if (!base || !input || !out) {
  throw new Error("Pass the Main URL, a recording manifest and an output directory");
}

const cut = z.tuple([z.string(), z.number().nonnegative(), z.number().positive()]);

const { market, device, shots } = z
  .object({
    device: z.enum(["iphone", "ipad", "phone"]),
    market: marketSchema,
    shots: z.record(z.string(), cut),
  })
  .parse(JSON.parse(readFileSync(input, "utf8")));

const play = device === "phone";
const store = play ? "play" : "apple";

if (!STORE_MARKETS[store].some((id) => id === market)) {
  throw new Error(`No ${store} listing for ${market}`);
}

const { width, height } = devices[device];
const destination = join(out, store, market, device);
mkdirSync(destination, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), "zoonk-preview-"));
const browser = await chromium.launch();

try {
  const overlay = await artwork({ base, device, dir, market, page: await browser.newPage() });

  for (const [name, scenes] of Object.entries(films(device))) {
    const inputs: string[] = [];
    const filters: string[] = [];
    const labels: string[] = [];

    const duration = scenes.reduce((total, [, seconds]) => total + seconds, 0);

    for (const [index, [scene, seconds]] of scenes.entries()) {
      const shot = shots[scene];

      if (!shot || shot[1] >= shot[2]) {
        throw new Error(`Missing or invalid cut for ${scene}`);
      }

      const [file, start, end] = shot;
      const source = resolve(dirname(input), file);
      const pre = Math.max(0, start - 4.5);

      const { stdout } = await run("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "csv=p=0:s=x",
        source,
      ]);

      const expected = { ipad: "2064x2752", iphone: "1320x2868", phone: "1080x2400" };

      if (stdout.trim() !== expected[device]) {
        throw new Error(`${scene}: expected ${expected[device]}, got ${stdout.trim()}`);
      }

      const { box, path } = await overlay(scene);

      inputs.push(
        "-threads",
        "1",
        "-ss",
        String(pre),
        "-t",
        String(end - pre),
        "-i",
        source,
        "-threads",
        "1",
        "-i",
        path,
      );

      const frames = seconds * 30;

      const scale =
        device === "ipad"
          ? `scale=${box.width}:${box.height}:flags=lanczos,setsar=1,pad=${width}:${height}:${box.x}:${box.y}:white`
          : `scale=${box.width}:${box.height}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1,pad=${width}:${height}:${box.x}+(${box.width}-iw)/2:${box.y}+(${box.height}-ih)/2:white`;

      filters.push(
        `[${index * 2}:v]tpad=stop_mode=clone:stop_duration=5,fps=30,trim=start=${start - pre}:end=${end - pre},setpts=PTS-STARTPTS,trim=end_frame=${frames},${box.filter},${scale},format=yuv420p[ui${index}]`,
        `[ui${index}][${index * 2 + 1}:v]overlay=0:0:format=yuv420,tpad=stop_mode=clone:stop_duration=${seconds},trim=end_frame=${frames},setpts=N/(30*TB)[s${index}]`,
      );

      labels.push(`[s${index}]`);
    }

    filters.push(`${labels.join("")}concat=n=${scenes.length}:v=1:a=0,format=yuv420p[out]`);

    await run("ffmpeg", [
      "-nostdin",
      "-v",
      "error",
      "-filter_complex_threads",
      "2",
      ...inputs,
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=48000:cl=stereo",
      "-filter_complex",
      filters.join(";"),
      "-map",
      "[out]",
      "-map",
      `${scenes.length * 2}:a`,
      "-t",
      String(duration),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-threads",
      "4",
      "-profile:v",
      "high",
      "-level:v",
      "4.0",
      "-pix_fmt",
      "yuv420p",
      "-b:v",
      "11000k",
      "-minrate",
      "11000k",
      "-maxrate",
      "11000k",
      "-bufsize",
      "11000k",
      "-x264-params",
      "nal-hrd=cbr:force-cfr=1",
      "-g",
      play ? "15" : "30",
      "-bf",
      "2",
      "-color_primaries",
      "bt709",
      "-colorspace",
      "bt709",
      "-color_trc",
      "bt709",
      "-c:a",
      process.platform === "darwin" ? "aac_at" : "aac",
      "-b:a",
      "256k",
      "-movflags",
      "+faststart",
      join(destination, `${name}.mp4`),
    ]);
  }
} finally {
  await browser.close();
  rmSync(dir, { force: true, recursive: true });
}
