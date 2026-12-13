import { z } from "zod";
import { explanationSchema, languageCodeSchema } from "./content-schemas";

/**
 * The sentence comes in `parts`, the pattern's marked, so every player draws the same underline
 * without searching for it.
 */
const grammarTipStepSchema = z
  .object({
    mistake: z.string().min(1).optional(),
    parts: z
      .array(z.object({ mark: z.literal(true).optional(), text: z.string().min(1) }).strict())
      .min(1),
    romanization: z.string().min(1).optional(),
    text: explanationSchema,
    translation: z.string().min(1).optional(),
  })
  .strict();

export const grammarTipSchema = z
  .object({ language: languageCodeSchema, steps: z.array(grammarTipStepSchema).min(1) })
  .strict();

export type GrammarTip = z.infer<typeof grammarTipSchema>;
