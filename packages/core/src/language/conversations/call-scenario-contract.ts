import { z } from "zod";

const hintPairs = z.array(z.object({ meaning: z.string(), phrase: z.string() }));

export const callScenarioSchema = z.object({
  character: z.object({ name: z.string(), place: z.string(), role: z.string() }),
  hintPairs: z
    .unknown()
    .transform((pairs) => hintPairs.safeParse(pairs).data)
    .optional(),
  hints: z.array(z.string()),
  openingLine: z.string(),
  situation: z.string(),
  title: z.string(),
});

export type CallScenario = z.infer<typeof callScenarioSchema>;
