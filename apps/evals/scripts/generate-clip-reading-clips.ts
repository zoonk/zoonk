import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { CLIP_READING_DIR, EVAL_DATA_DIR, TEST_CASES } from "@/tasks/check-clip-reading/test-cases";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { logInfo } from "@zoonk/utils/logger";

async function generateClip({ clip, text, voicedAs }: (typeof TEST_CASES)[number]["userInput"]) {
  const file = path.join(EVAL_DATA_DIR, clip);

  if (!voicedAs || existsSync(file)) {
    return;
  }

  const { data, error } = await generateLanguageAudio({ language: voicedAs, text });

  if (error) {
    throw error;
  }

  await writeFile(file, data.audio);
  logInfo(`Saved ${file} (speech cost: ${data.provenance.costUsd ?? "unavailable"} USD)`);
}

await mkdir(path.join(EVAL_DATA_DIR, CLIP_READING_DIR), { recursive: true });

for (const { userInput } of TEST_CASES) {
  // oxlint-disable-next-line no-await-in-loop -- One clip at a time keeps text-to-speech well under its rate limits.
  await generateClip(userInput);
}
