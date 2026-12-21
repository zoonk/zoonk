/* oxlint-disable no-await-in-loop -- Each worker makes one clip at a time. */
/**
 * Makes the clips `sound.py` mixes: music, voices and effects, from the film's `sound-sources.json`.
 *
 *   node film/make-sound.mts <film> <audio folder> [clip,clip]
 *
 * Skips a clip that's already there unless it's named.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { gateway } from "./gateway.mts";

const WORKERS = 4;

const clip = z.object({
  id: z.string(),
  instructions: z.string().optional(),
  seconds: z.number().optional(),
  text: z.string(),
  voice: z.string().optional(),
});

const sources = z.object({
  fx: z.array(clip),
  models: z.object({ fx: z.string(), music: z.string(), vo: z.string() }),
  music: z.array(clip),
  vo: z.array(clip),
});

const [film, folder, names] = process.argv.slice(2);

if (!film || !folder) {
  throw new Error("Usage: node film/make-sound.mts <film> <audio folder> [clip,clip]");
}

const out = resolve(folder);
const only = names?.split(",");
const file = join(import.meta.dirname, "films", film, "sound-sources.json");
const { models, ...kinds } = sources.parse(JSON.parse(await readFile(file, "utf8")));
const known = new Set([...kinds.music, ...kinds.vo, ...kinds.fx].map(({ id }) => id));
const unknown = only?.filter((id) => !known.has(id)) ?? [];

if (unknown.length > 0) {
  throw new Error(`No clip named ${unknown.join(", ")} in sound-sources.json.`);
}

const { generateSpeech } = gateway();
const MS = 1000;

type Kind = keyof typeof kinds;

function elevenlabs(kind: Kind, seconds = 1): Record<string, Record<string, boolean | number>> {
  return {
    elevenlabs:
      kind === "music"
        ? { forceInstrumental: true, musicLengthMs: seconds * MS }
        : { durationSeconds: seconds, promptInfluence: 0.6 },
  };
}

async function make(kind: Kind, { id, seconds, ...said }: z.infer<typeof clip>) {
  // A gasp or a laugh is an effect. Only words need a voice.
  const speaks = Boolean(said.voice);

  const { audio } = await generateSpeech({
    ...said,
    model: kind === "vo" && !speaks ? models.fx : models[kind],
    ...(!speaks && { providerOptions: elevenlabs(kind, seconds) }),
  });

  const type = audio.mediaType === "audio/wav" ? "wav" : "mp3";
  await writeFile(join(out, kind, `${id}.${type}`), audio.uint8Array);
  process.stdout.write(`${kind}/${id}.${type}\n`);
}

const jobs: { kind: Kind; source: z.infer<typeof clip> }[] = [];

for (const kind of ["music", "vo", "fx"] as const) {
  await mkdir(join(out, kind), { recursive: true });
  const files = await readdir(join(out, kind));
  const made = new Set(files.map((name) => name.replace(/\.\w+$/u, "")));

  jobs.push(
    ...kinds[kind]
      .filter(({ id }) => (only ? only.includes(id) : !made.has(id)))
      .map((source) => ({ kind, source })),
  );
}

await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      await make(job.kind, job.source);
    }
  }),
);
