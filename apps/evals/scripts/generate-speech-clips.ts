import path from "node:path";
import { PRONUNCIATION_CLIP_CASES } from "@/tasks/assess-pronunciation/test-cases";
import { SPEECH_CLIPS_DIR } from "@/tasks/transcribe-speech/task";
import { TEST_CASES } from "@/tasks/transcribe-speech/test-cases";
import { saveClips } from "./_utils/save-clips";

await saveClips(
  [...TEST_CASES, ...PRONUNCIATION_CLIP_CASES].map(({ id, userInput }) => ({
    file: path.join(SPEECH_CLIPS_DIR, `${id}.mp3`),
    language: userInput.language,
    text: userInput.spokenText,
  })),
);
