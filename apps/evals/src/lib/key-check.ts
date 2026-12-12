import path from "node:path";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { Output, generateText } from "ai";
import z from "zod";
import { hashJson } from "./comparisons/identity";
import { readOptional, writeRecord } from "./comparisons/storage";
import { getCallCost } from "./cost";
import keyFlawsPrompt from "./key-flaws-prompt.md";
import { keyFlawSchema, toTokenUsage } from "./types";

const SOLVER_MODEL = "openai/gpt-6.3-astra";

/**
 * Solves are stored by their prompt, not their model, so upgrading the solver to the latest Astra
 * keeps every saved solve. The model in the hash is the one the saved solves were first filed under.
 */
const solver = hashJson({ instructions: keyFlawsPrompt, model: "openai/gpt-6.2-astra" });

const solvedSchema = z.object({
  costUsd: z.number().nonnegative(),
  keyFlaws: z.array(keyFlawSchema),
});

export type KeySolve = { locators: string[]; output: string; prompt: string };

export function keyFlawsFor(locators: string[] | undefined) {
  return locators?.length
    ? z.array(keyFlawSchema.extend({ itemLocator: z.enum(locators) }))
    : z.array(keyFlawSchema).length(0);
}

/** A solve is stored by everything it reads, so a stored one is always the answer to this solve. */
export function keySolveFile(taskId: string, { locators, output, prompt }: KeySolve) {
  return path.join(
    process.cwd(),
    "eval-results",
    "key-solves",
    taskId,
    `${hashJson({ locators, output, prompt, solver })}.json`,
  );
}

export async function solveAnswerKeys({ taskId, ...solve }: KeySolve & { taskId: string }) {
  const { locators, output, prompt } = solve;
  const file = keySolveFile(taskId, solve);
  const saved = await readOptional(file, solvedSchema);

  if (saved) {
    return { costUsd: 0, keyFlaws: saved.keyFlaws };
  }

  const result = await generateText({
    instructions: keyFlawsPrompt,
    model: SOLVER_MODEL,
    output: Output.object({ schema: z.object({ keyFlaws: keyFlawsFor(locators) }) }),
    prompt: JSON.stringify({ input: prompt, result: output }),
  });

  const { keyFlaws } = result.output;

  if (new Set(keyFlaws.map((flaw) => flaw.itemLocator)).size !== keyFlaws.length) {
    throw new Error("Duplicate answer-key finding.");
  }

  const costUsd = getCallCost({
    modelId: SOLVER_MODEL,
    prices: GATEWAY_PRICES,
    usage: toTokenUsage(result.usage),
  });

  await writeRecord(file, solvedSchema, { costUsd, keyFlaws }, true);
  return { costUsd, keyFlaws };
}
