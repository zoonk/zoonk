import z from "zod";
import { judge } from "./judge";
import { keyFlawsFor } from "./key-check";
import keyFlawsPrompt from "./key-flaws-prompt.md";
import { calculateScore } from "./score-calculation";
import { formatScoreCategories, resolveCategoryScores } from "./score-categories";
import systemPrompt from "./system-prompt.md";
import {
  type KeyFlaw,
  type ScoreCategory,
  type ScoreStep,
  type TaskScoreResult,
  categorizedScoreSchema,
  keyFlawSchema,
  scoreSchema,
} from "./types";

const SCORE_STEP_KINDS = ["majorErrors", "minorErrors", "potentialImprovements"] as const;

export function createFixedScore({ conclusion, score }: { conclusion: string; score: number }) {
  const steps: ScoreStep[] = SCORE_STEP_KINDS.map((kind) => ({ conclusion, kind, score }));

  return { score, steps };
}

/** The production system prompt is excluded so a bad prompt cannot become part of the grading rubric. */
export async function generateScore(params: {
  expectations: string;
  prompt: string;
  output: string;
  scoreCategories?: ScoreCategory[];
  keyFlawLocators?: string[];
}): Promise<TaskScoreResult> {
  const { expectations, prompt, output, scoreCategories, keyFlawLocators } = params;
  const instructions = keyFlawLocators ? `${systemPrompt}\n\n${keyFlawsPrompt}` : systemPrompt;

  const categoriesSection = scoreCategories
    ? `
    **Score categories**
    Score every category independently. A strength in one category must not erase a weakness in another.

    ${formatScoreCategories(scoreCategories)}
    `
    : "";

  const evalPrompt = `
    **Expectations**
    ${expectations}

    ${categoriesSection}

    **User provided values**
    ${prompt}

    **Result**
    ${output}
  `;

  if (scoreCategories) {
    const { judge: judgeRun, output: result } = await judge({
      instructions,
      prompt: evalPrompt,
      schema: keyFlawLocators
        ? categorizedScoreSchema.extend({ keyFlaws: keyFlawsFor(keyFlawLocators) })
        : categorizedScoreSchema,
    });

    const categoryScores = resolveCategoryScores({
      categories: scoreCategories,
      judgeScores: result.categoryScores,
    });

    return {
      categoryScores,
      judge: judgeRun,
      ...resolveKeyFlaws({ locators: keyFlawLocators, result }),
      score: calculateScore({ categoryScores, steps: result.steps }),
      steps: result.steps,
    };
  }

  const { judge: judgeRun, output: result } = await judge({
    instructions: systemPrompt,
    prompt: evalPrompt,
    schema: scoreSchema,
  });

  return { judge: judgeRun, score: calculateScore({ steps: result.steps }), steps: result.steps };
}

function resolveKeyFlaws({
  locators,
  result,
}: {
  locators?: string[];
  result: { steps: ScoreStep[]; keyFlaws?: KeyFlaw[] };
}): { keyFlaws?: KeyFlaw[]; itemsScored?: number } {
  if (!locators) {
    return {};
  }

  const flaws = z.array(keyFlawSchema).parse(result.keyFlaws);
  const flagged = new Set(flaws.map((flaw) => flaw.itemLocator));

  if (flagged.size !== flaws.length) {
    throw new Error("Judge returned duplicate key-flaw item locators.");
  }

  return { itemsScored: locators.length, keyFlaws: flaws };
}
