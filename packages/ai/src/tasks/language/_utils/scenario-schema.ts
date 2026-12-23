import { z } from "zod";

export const hintPairsSchema = z.array(z.object({ meaning: z.string(), phrase: z.string() }));

type HintPairs = z.infer<typeof hintPairsSchema>;
export type CallHints = { hints: string[]; hintPairs?: HintPairs };

export function callHints(hintPairs: HintPairs): CallHints {
  return { hintPairs, hints: hintPairs.map((pair) => pair.phrase) };
}

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the character's facts come before the lines and hints that use them. */
export const scenarioSchema = z.object({
  title: z.string(),
  situation: z.string(),
  character: z.object({ name: z.string(), role: z.string(), place: z.string() }),
  characterBrief: z.string(),
  openingLine: z.string(),
  hints: hintPairsSchema,
});

/**
 * A speaking mock follows the exam's parts, in order, and the app shows them as the call goes.
 * `lines` is the examiner's whole script: the call's instructions print it, and code marks a part
 * finished from the lines it hears.
 */
export const mockScenarioSchema = z.object({
  title: z.string(),
  situation: z.string(),
  character: z.object({ name: z.string(), role: z.string(), place: z.string() }),
  objectives: z
    .array(
      z.object({ label: z.string(), description: z.string(), lines: z.array(z.string()).min(1) }),
    )
    .min(1),
  openingLine: z.string(),
  hints: hintPairsSchema,
});
/* oxlint-enable eslint/sort-keys */
