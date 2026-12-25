import path from "node:path";
import { LOOK_ALIKE_CLIPS_DIR, TEST_CASES } from "@/tasks/check-word-pronunciation/test-cases";
import { saveClips } from "./_utils/save-clips";

await saveClips(
  TEST_CASES.map(({ userInput: { clipId, speechText, voicedAs, word } }) => ({
    file: path.join(LOOK_ALIKE_CLIPS_DIR, `${clipId}.mp3`),
    language: voicedAs,
    text: speechText ?? word,
  })),
);
