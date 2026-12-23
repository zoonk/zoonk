/* oxlint-disable no-await-in-loop -- Each worker makes one recording at a time. */
/**
 * Records a video's voice and music from its `video.json`: one clip per scene, then one track.
 *
 *   pnpm --filter studio explainer:audio <video folder> [scene,scene,music]
 *
 * Skips a recording that's already there unless it's named, or its scene says something else now. `said.json` keeps
 * the words of each one.
 */
import { existsSync } from "node:fs";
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

if (scenes.includes(MUSIC)) {
  throw new Error("A scene can't be called music: that's the name of the track.");
}

const known = [...scenes, MUSIC];
const only = names?.split(",");
const unknown = only?.filter((name) => !known.includes(name)) ?? [];

if (unknown.length > 0) {
  throw new Error(`Nothing named ${unknown.join(", ")}. This video has: ${known.join(", ")}`);
}

await mkdir(out, { recursive: true });

const recorded = await readdir(out);
const filesOf = (name: string) => recorded.filter((file) => file.replace(/\.\w+$/u, "") === name);

const saying = (name: string) =>
  lines
    .filter(({ scene }) => scene === name)
    .map(({ say }) => say)
    .join("\n");

const saidPath = join(out, "said.json");

const said = existsSync(saidPath)
  ? z.record(z.string(), z.string()).parse(JSON.parse(await readFile(saidPath, "utf8")))
  : {};

const isMissing = (name: string) =>
  filesOf(name).length === 0 || (name in said && said[name] !== saying(name));

const jobs = known.filter((name) => (only ? only.includes(name) : isMissing(name)));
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

  return {
    instructions: voice.instructions,
    model: voice.model,
    text: saying(name),
    voice: voice.name,
  };
}

async function record(name: string) {
  // A retry the SDK makes on its own is paid for too, so a failed clip waits for the next run.
  const { audio } = await generateSpeech({ ...request(name), maxRetries: 0 });
  const type = audio.mediaType === "audio/wav" ? "wav" : "mp3";

  await Promise.all(filesOf(name).map((file) => rm(join(out, file))));
  await writeFile(join(out, `${name}.${type}`), audio.uint8Array);

  if (name !== MUSIC) {
    said[name] = saying(name);
  }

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

if (Object.keys(said).length > 0) {
  await writeFile(saidPath, `${JSON.stringify(said, null, 2)}\n`);
}

if (failed.length > 0) {
  process.stderr.write(`Run it again to make only what's missing: ${failed.join(", ")}\n`);
  process.exitCode = 1;
}
