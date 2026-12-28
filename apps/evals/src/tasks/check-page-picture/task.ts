import { createBooleanScorer } from "@/lib/evaluation-routes";
import { readDatasetImage } from "@/lib/image-files";
import { type Task } from "@/lib/types";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import sharp from "sharp";
import { type PagePictureExpected, type PagePictureInput, TEST_CASES } from "./test-cases";

const JPEG_QUALITY = 85;
const LONG_EDGE = 768;

async function readPicture({ file, svg }: PagePictureInput): Promise<Uint8Array> {
  if (file) {
    return readDatasetImage({ fileName: file.name, taskId: file.taskId });
  }

  if (!svg) {
    throw new Error("A picture case needs a file or a drawing.");
  }

  return Buffer.from(svg);
}

async function checkPicture({ model, ...input }: PagePictureInput & { model: string }) {
  const data = await sharp(await readPicture(input))
    .resize({ fit: "inside", height: LONG_EDGE, width: LONG_EDGE, withoutEnlargement: true })
    .flatten({ background: "white" })
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer();

  const run = await checkPagePicture({
    image: { data: new Uint8Array(data), mediaType: "image/jpeg" },
    model,
    useFallback: false,
  });

  return {
    data: { refused: run.refused },
    probabilities: { true: run.probability },
    systemPrompt: run.systemPrompt,
    usage: run.usage,
    userPrompt: run.state,
  };
}

export const checkPagePictureTask: Task<
  PagePictureInput,
  PagePictureExpected,
  PagePictureExpected
> = {
  description: "Decide whether a picture must stay off someone's public page",
  evaluate: checkPicture,
  generate: checkPicture,
  id: "check-page-picture",
  name: "Check a page's picture",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code refuses the picture",
    reason:
      "A harmful picture reaches strangers under Zoonk's name, and a refused honest one tells someone their work or face isn't welcome",
    waits: "Someone waits after choosing a picture",
  },
  score: createBooleanScorer({ field: "refused", labels: { no: "stays", yes: "refused" } }),
  testCases: TEST_CASES,
};
