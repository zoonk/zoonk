import { Output, generateText } from "ai";
import { readEvalImage } from "./image-files";
import imageJudgePrompt from "./image-judge-system-prompt.md";
import { assertPaidScoring } from "./paid-scoring";
import { calculateScore } from "./score-calculation";
import { formatScoreCategories, resolveCategoryScores } from "./score-categories";
import {
  type CategoryScore,
  type ScoreCategory,
  type TaskScoreResult,
  type TestCase,
  categorizedScoreSchema,
  getJudgeExpectations,
  toTokenUsage,
} from "./types";

const IMAGE_JUDGE_MODEL_ID = "anthropic/claude-opus-5.5";

async function judgeImage({
  expectations,
  image,
  scene,
  scoreCategories,
}: {
  expectations: string;
  image: Uint8Array;
  scene: string;
  scoreCategories: ScoreCategory[];
}): Promise<TaskScoreResult> {
  assertPaidScoring();

  const prompt = `
    **Expectations**
    ${expectations}

    **Score categories**
    Score every category independently. A strength in one category must not erase a weakness in another.

    ${formatScoreCategories(scoreCategories)}

    **Scene**
    ${scene}
  `;

  const { output, usage } = await generateText({
    instructions: imageJudgePrompt,
    messages: [
      {
        content: [
          { text: prompt, type: "text" },
          { data: image, mediaType: "image/webp", type: "file" },
        ],
        role: "user",
      },
    ],
    model: IMAGE_JUDGE_MODEL_ID,
    output: Output.object({ schema: categorizedScoreSchema }),
  });

  const categoryScores = resolveCategoryScores({
    categories: scoreCategories,
    judgeScores: output.categoryScores,
  });

  return {
    categoryScores,
    judge: { modelId: IMAGE_JUDGE_MODEL_ID, usage: toTokenUsage(usage) },
    score: calculateScore({ categoryScores, steps: output.steps }),
    steps: output.steps,
  };
}

export async function scoreEvalImage({
  checks = [],
  imagePath,
  scene,
  scoreCategories,
  testCase,
}: {
  checks?: ((image: Uint8Array) => Promise<CategoryScore>)[];
  imagePath: string;
  scene: string;
  scoreCategories: ScoreCategory[];
  testCase: TestCase;
}): Promise<TaskScoreResult> {
  const image = await readEvalImage(imagePath);

  const [judged, ...checked] = await Promise.all([
    judgeImage({ expectations: getJudgeExpectations(testCase), image, scene, scoreCategories }),
    ...checks.map((check) => check(image)),
  ]);

  const categoryScores = [...(judged.categoryScores ?? []), ...checked];

  return {
    ...judged,
    categoryScores,
    score: calculateScore({ categoryScores, steps: judged.steps }),
  };
}
