/* oxlint-disable no-await-in-loop -- Each worker makes one recording at a time. */
/**
 * Records a video's voice and music from its `video.json`: one clip per scene, then one track.
 *
 *   pnpm --filter studio explainer:audio <video folder> [scene,scene,music]
 *
 * Skips a recording that's already there unless it's named.
 */
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { gateway } from "../film/gateway.mts";

const WORKERS = 4;
const MS = 1000;
const MUSIC = "music";

const schema = z.object({
  lines: z.array(z.object({ say: z.string(), scene: z.string() })),
  music: z.object({ model: z.string(), prompt: z.string(), seconds: z.number() }),
  voice: z.object({ instructions: z.string(), model: z.string(), name: z.string() }),
});

const [folder, names] = process.argv.slice(2);

if (!folder) {
  throw new Error("Usage: pnpm --filter studio explainer:audio <video folder> [scene,scene,music]");
}

const video = resolve(folder);
const out = join(video, "audio");
const { lines, music, voice } = schema.parse(
  JSON.parse(await readFile(join(video, "video.json"), "utf8")),
);

const scenes = [...new Set(lines.map(({ scene }) => scene))];
const known = [...scenes, MUSIC];
const only = names?.split(",");
const unknown = only?.filter((name) => !known.includes(name)) ?? [];

if (unknown.length > 0) {
  throw new Error(`Nothing named ${unknown.join(", ")}. This video has: ${known.join(", ")}`);
}

await mkdir(out, { recursive: true });

const recorded = await readdir(out);
const filesOf = (name: string) => recorded.filter((file) => file.replace(/\.\w+$/u, "") === name);
const jobs = known.filter((name) => (only ? only.includes(name) : filesOf(name).length === 0));
const { generateSpeech } = gateway();

function request(name: string) {
  if (name === MUSIC) {
    return {
      model: music.model,
      providerOptions: {
        elevenlabs: { forceInstrumental: true, musicLengthMs: music.seconds * MS },
      },
      text: music.prompt,
    };
  }

  const said = lines.filter(({ scene }) => scene === name).map(({ say }) => say);

  return {
    instructions: voice.instructions,
    model: voice.model,
    text: said.join("\n"),
    voice: voice.name,
  };
}

async function record(name: string) {
  // A retry the SDK makes on its own is paid for too, so a failed clip waits for the next run.
  const { audio } = await generateSpeech({ ...request(name), maxRetries: 0 });
  const type = audio.mediaType === "audio/wav" ? "wav" : "mp3";

  await Promise.all(filesOf(name).map((file) => rm(join(out, file))));
  await writeFile(join(out, `${name}.${type}`), audio.uint8Array);
  process.stdout.write(`${name}.${type}\n`);
}

const failed: string[] = [];

await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let name = jobs.shift(); name; name = jobs.shift()) {
      try {
        await record(name);
      } catch (error) {
        failed.push(name);
        process.stderr.write(`${name} failed: ${String(error)}\n`);
      }
    }
  }),
);

if (failed.length > 0) {
  process.stderr.write(`Run it again to make only what's missing: ${failed.join(", ")}\n`);
  process.exitCode = 1;
}
