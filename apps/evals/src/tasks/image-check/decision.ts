import { readDatasetImage } from "@/lib/image-files";
import { evaluateQuestions } from "@zoonk/ai/evaluate/evaluate-questions";
import {
  IMAGE_CHECK_INSTRUCTIONS,
  type ImageCheckVerdict,
  describeImageCheckInput,
} from "@zoonk/ai/tasks/images/image-check";
import sharp from "sharp";
import { type ImageCheckCaseInput } from "./test-cases";

const CHECKS = ["matchesScene", "onStyle", "textCorrect"] as const;

type Check = (typeof CHECKS)[number];

const EVEN_ODDS = 0.5;

/** Jev takes PNG and JPEG only; production stores pictures as WebP and would convert the same way. */
const WEBP_UNSUPPORTED = new Set(["typesafe-ai/jev-1.16.0", "typesafe-ai/jev-1.14.0"]);

export async function toDecisionImage({ data, model }: { data: Uint8Array; model: string }) {
  if (!WEBP_UNSUPPORTED.has(model)) {
    return { data, mediaType: "image/webp" };
  }

  return { data: new Uint8Array(await sharp(data).png().toBuffer()), mediaType: "image/png" };
}

/** The production prompt's opening (minus the `problems` list a decision model can't write) and one section per question. */
function splitInstructions(prompt: string): { intro: string; sections: Record<Check, string> } {
  const [head = "", ...parts] = prompt.split(/^## /mu);

  const intro = head
    .split("\n\n")
    .filter((paragraph) => !paragraph.includes("`problems`"))
    .join("\n\n")
    .trim();

  const sections = Object.fromEntries(
    parts.map((part) => {
      const [name = "", ...body] = part.split("\n");
      return [name.trim(), body.join("\n").trim()];
    }),
  ) as Record<Check, string>;

  return { intro, sections };
}

const { intro, sections } = splitInstructions(IMAGE_CHECK_INSTRUCTIONS);

const QUESTIONS = Object.fromEntries(
  CHECKS.map((check) => [
    check,
    {
      criteria: {
        false: `The picture fails ${check} as described.`,
        true: `The picture passes ${check} as described.`,
      },
      instructions: `${intro}\n\nAnswer only this question about the picture.\n\n## ${check}\n\n${sections[check]}`,
      type: "boolean",
    } as const,
  ]),
) as Record<
  Check,
  { criteria: { false: string; true: string }; instructions: string; type: "boolean" }
>;

/** The image check asked of a decision model: the same three questions, read off one picture. */
export async function checkImageByDecision({
  alt,
  imageFile,
  language,
  model,
  scene,
}: ImageCheckCaseInput & { model: string }) {
  const data = await readDatasetImage({ fileName: imageFile, taskId: "image-check" });
  const userPrompt = describeImageCheckInput({ alt, language, scene });

  const run = await evaluateQuestions({
    files: [await toDecisionImage({ data, model })],
    input: { PICTURE_REQUEST: userPrompt },
    model,
    questions: QUESTIONS,
    task: "evals",
  });

  const probabilities = Object.fromEntries(
    CHECKS.map((check) => [check, run.answers[check].probability]),
  ) as Record<Check, number>;

  const passes = (check: Check) => probabilities[check] >= EVEN_ODDS;

  const verdict: ImageCheckVerdict = {
    matchesScene: passes("matchesScene"),
    onStyle: passes("onStyle"),
    passed: CHECKS.every((check) => passes(check)),
    problems: CHECKS.filter((check) => !passes(check)).map(
      (check) => `${check}: ${probabilities[check].toFixed(2)}`,
    ),
    textCorrect: passes("textCorrect"),
  };

  return {
    data: verdict,
    probabilities,
    systemPrompt: JSON.stringify(QUESTIONS),
    usage: run.usage,
    userPrompt,
  };
}
