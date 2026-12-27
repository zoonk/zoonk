import { readDatasetImage } from "@/lib/image-files";
import { type Task } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { type ImageCheckVerdict, checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { checkImageByDecision } from "./decision";
import { scorePictureCheck } from "./score";
import { type ImageCheckCaseInput, type ImageCheckExpected, TEST_CASES } from "./test-cases";

const TASK_ID = "image-check";

async function generate({
  alt,
  imageFile,
  language,
  model,
  reasoning,
  scene,
  useFallback,
}: ImageCheckCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const data = await readDatasetImage({ fileName: imageFile, taskId: TASK_ID });
  const image = { data, mediaType: "image/webp" };

  return checkLessonImage({ alt, image, language, model, reasoning, scene, useFallback });
}

export const imageCheckTask: Task<ImageCheckCaseInput, ImageCheckVerdict, ImageCheckExpected> = {
  description:
    "Decide whether a generated lesson image shows its scene, is on style and has correct text",
  evaluate: checkImageByDecision,
  generate,
  id: TASK_ID,
  name: "Image check",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a picture is usable or redrawn",
    reason: "A wrong picture that passes teaches something false, and a check costs under a cent",
    waits: "Nobody, but a wrong picture stays on its screen until the check ends",
  },
  score: scorePictureCheck,
  testCases: TEST_CASES,
};
