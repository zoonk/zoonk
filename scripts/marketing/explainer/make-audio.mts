/**
 * Records a video's voices from its `video.json`: one clip for each scene, one more for anyone else
 * who speaks in it, named `scene-speaker`. A playlist's videos share one track, so `music` is
 * recorded only when it's named.
 *
 *   pnpm --filter studio explainer:audio <video folder> [clip,clip,music]
 *
 * Skips a recording that's already there unless it's named, or its lines changed. `said.json` keeps
 * the words of each one.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { gateway } from "../film/gateway.mts";
import { recordAll, saveRecording } from "../film/recordings.mts";

const MS = 1000;
const MUSIC = "music";

const speaker = z.object({ instructions: z.string(), name: z.string() });

const schema = z.object({
  lines: z.array(
    z.object({
      again: z.string().optional(),
      say: z.string().optional(),
      scene: z.string(),
      speaker: z.string().optional(),
    }),
  ),
  music: z.object({ model: z.string(), prompt: z.string(), seconds: z.number() }),
  speakers: z.record(z.string(), speaker).default({}),
  voice: speaker.extend({ model: z.string() }),
});

const [folder, names] = process.argv.slice(2);

if (!folder) {
  throw new Error("Usage: pnpm --filter studio explainer:audio <video folder> [clip,clip,music]");
}

const video = resolve(folder);
const out = join(video, "audio");

const { lines, music, speakers, voice } = schema.parse(
  JSON.parse(await readFile(join(video, "video.json"), "utf8")),
);

// A line with `again` plays another one's recording, so it isn't recorded.
const recordings = Map.groupBy(
  lines.filter(({ again }) => !again),
  (line) => (line.speaker ? `${line.scene}-${line.speaker}` : line.scene),
);

if (recordings.has(MUSIC)) {
  throw new Error("A scene can't be called music: that's the name of the track.");
}

const known = [...recordings.keys(), MUSIC];
const only = names?.split(",");
const unknown = only?.filter((name) => !known.includes(name)) ?? [];

if (unknown.length > 0) {
  throw new Error(`Nothing named ${unknown.join(", ")}. This video has: ${known.join(", ")}`);
}

await mkdir(out, { recursive: true });

const recorded = await readdir(out);
const filesOf = (name: string) => recorded.filter((file) => file.replace(/\.\w+$/u, "") === name);

const saying = (name: string) => (recordings.get(name) ?? []).map(({ say }) => say).join("\n");

function speakerOf(name: string) {
  const who = recordings.get(name)?.[0]?.speaker;

  if (!who) {
    return voice;
  }

  const found = speakers[who];

  if (!found) {
    throw new Error(`Nobody in speakers is called ${who}.`);
  }

  return found;
}

const saidPath = join(out, "said.json");

const said = existsSync(saidPath)
  ? z.record(z.string(), z.string()).parse(JSON.parse(await readFile(saidPath, "utf8")))
  : {};

const isMissing = (name: string) =>
  filesOf(name).length === 0 || (name in said && said[name] !== saying(name));

const jobs = only
  ? known.filter((name) => only.includes(name))
  : [...recordings.keys()].filter((name) => isMissing(name));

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

  const { instructions, name: voiceName } = speakerOf(name);

  return { instructions, model: voice.model, text: saying(name), voice: voiceName };
}

async function record(name: string) {
  // A retry the SDK makes on its own is paid for too, so a failed clip waits for the next run.
  const { audio } = await generateSpeech({ ...request(name), maxRetries: 0 });
  await saveRecording({ audio, folder: out, name });

  if (name !== MUSIC) {
    said[name] = saying(name);
  }
}

await recordAll(
  jobs.map((id) => ({ id })),
  async ({ id }) => record(id),
);

if (Object.keys(said).length > 0) {
  await writeFile(saidPath, `${JSON.stringify(said, null, 2)}\n`);
}

if (!only && filesOf(MUSIC).length === 0) {
  process.stdout.write(
    "No music yet. Copy the playlist's track to audio/, or add `music` to record its first one.\n",
  );
}
