import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { logInfo } from "@zoonk/utils/logger";

type Clip = { file: string; language: string; text: string };

async function saveClip({ file, language, text }: Clip) {
  if (existsSync(file)) {
    return;
  }

  const { data, error } = await generateLanguageAudio({ language, text });

  if (error) {
    throw error;
  }

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data.audio);
  logInfo(`Saved ${file} (speech cost: ${data.provenance.costUsd ?? "unavailable"} USD)`);
}

export async function saveClips(clips: Clip[]) {
  for (const clip of clips) {
    // oxlint-disable-next-line no-await-in-loop -- One clip at a time keeps text-to-speech well under its rate limits.
    await saveClip(clip);
  }
}
