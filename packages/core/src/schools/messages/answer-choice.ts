import { z } from "zod";

/** One tap a message offers, by the key it's answered with. */
export const answerChoiceSchema = z
  .object({ key: z.string(), label: z.string() })
  .meta({ id: "AnswerChoice" });
