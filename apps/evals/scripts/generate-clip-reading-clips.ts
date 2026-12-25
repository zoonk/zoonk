import path from "node:path";
import { EVAL_DATA_DIR, TEST_CASES } from "@/tasks/check-clip-reading/test-cases";
import { saveClips } from "./_utils/save-clips";

await saveClips(
  TEST_CASES.flatMap(({ userInput: { clip, text, voicedAs } }) =>
    voicedAs ? [{ file: path.join(EVAL_DATA_DIR, clip), language: voicedAs, text }] : [],
  ),
);
