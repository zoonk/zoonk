import path from "node:path";
import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";
import { Output, generateText } from "ai";
import z from "zod";
import { hashJson } from "./comparisons/identity";
import { readOptional, writeRecord } from "./comparisons/storage";
import { getCallCost } from "./cost";
import keyFlawsPrompt from "./key-flaws-prompt.md";
import { keyFlawSchema, toTokenUsage } from "./types";

const SOLVER_MODEL = "openai/gpt-6.2-astra";
const solver = hashJson({ instructions: keyFlawsPrompt, model: SOLVER_MODEL });

const solvedSchema = z.object({
  costUsd: z.number().nonnegative(),
  input: z.string(),
  keyFlaws: z.array(keyFlawSchema),
});

export function keyFlawsFor(locators: string[] | undefined) {
  return locators?.length
    ? z.array(keyFlawSchema.extend({ itemLocator: z.enum(locators) }))
    : z.array(keyFlawSchema).length(0);
}

export function keySolveFile({
  outputHash,
  prompt,
  taskId,
}: {
  outputHash: string;
  prompt: string;
  taskId: string;
}) {
  return path.join(
    process.cwd(),
    "eval-results",
    "key-solves",
    taskId,
    `${hashJson({ outputHash, prompt, solver })}.json`,
  );
}

export async function solveAnswerKeys({
  file,
  locators,
  output,
  prompt,
}: {
  file: string;
  locators: string[];
  output: string;
  prompt: string;
}) {
  const input = hashJson({ locators, output, prompt });
  const saved = await readOptional(file, solvedSchema);

  if (saved?.input === input) {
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

  await writeRecord(file, solvedSchema, { costUsd, input, keyFlaws }, true);
  return { costUsd, keyFlaws };
}
