import z from "zod";
import { SCORING_JUDGE_VERSION, judge } from "./judge";
import { keyFlawsFor } from "./key-check";
import keyFlawsPrompt from "./key-flaws-prompt.md";
import systemPrompt from "./system-prompt.md";
import {
  type Criterion,
  type KeyFlaw,
  type ScoreStep,
  type TaskScoreResult,
  keyFlawSchema,
} from "./types";

const SCORE_STEP_KINDS = ["majorErrors", "minorErrors", "potentialImprovements"] as const;

export function createFixedScore({ conclusion, score }: { conclusion: string; score: number }) {
  const steps: ScoreStep[] = SCORE_STEP_KINDS.map((kind) => ({ conclusion, kind, score }));

  return { score, steps };
}

function formatCriteria(criteria: Criterion[]): string {
  return criteria
    .map((criterion) => `### ${criterion.label} (\`${criterion.id}\`)\n${criterion.expectations}`)
    .join("\n\n");
}

function judgmentSchema(criteria: Criterion[]) {
  const [first, ...rest] = criteria.map((criterion) => criterion.id);

  if (!first) {
    throw new Error("The judge reads a task's criteria, and this task has none.");
  }

  return z.object({
    problems: z.array(
      z.object({
        criterion: z.enum([first, ...rest]),
        problem: z.string(),
        severity: z.enum(["major", "minor"]),
      }),
    ),
    score: z.number().min(1).max(10),
  });
}

/** The production system prompt is excluded so a bad prompt cannot become part of the grading. */
export async function generateScore(params: {
  criteria: Criterion[];
  expectations: string;
  prompt: string;
  output: string;
  keyFlawLocators?: string[];
}): Promise<TaskScoreResult> {
  const { criteria, expectations, prompt, output, keyFlawLocators } = params;
  const schema = judgmentSchema(criteria);

  const { judge: judgeRun, output: result } = await judge({
    instructions: keyFlawLocators ? `${systemPrompt}\n\n${keyFlawsPrompt}` : systemPrompt,
    prompt: `
    **Criteria**
    ${formatCriteria(criteria)}

    **Expectations**
    ${expectations}

    **User provided values**
    ${prompt}

    **Result**
    ${output}
  `,
    schema: keyFlawLocators ? schema.extend({ keyFlaws: keyFlawsFor(keyFlawLocators) }) : schema,
  });

  return {
    judge: { ...judgeRun, version: SCORING_JUDGE_VERSION },
    ...resolveKeyFlaws({
      keyFlaws: "keyFlaws" in result ? result.keyFlaws : undefined,
      locators: keyFlawLocators,
    }),
    problems: result.problems,
    score: result.score,
  };
}

function resolveKeyFlaws({ keyFlaws, locators }: { keyFlaws: unknown; locators?: string[] }): {
  keyFlaws?: KeyFlaw[];
  itemsScored?: number;
} {
  if (!locators) {
    return {};
  }

  const flaws = z.array(keyFlawSchema).parse(keyFlaws);
  const flagged = new Set(flaws.map((flaw) => flaw.itemLocator));

  if (flagged.size !== flaws.length) {
    throw new Error("Judge returned duplicate key-flaw item locators.");
  }

  return { itemsScored: locators.length, keyFlaws: flaws };
}
