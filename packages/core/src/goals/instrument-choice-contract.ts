import { z } from "zod";
import { instrumentIdSchema } from "../library/instruments/play-contract";

const INSTRUMENT_FAMILIES = ["bowed", "brass", "frets", "keys", "voice", "woodwind"] as const;

export const instrumentChoiceSchema = z
  .object({
    family: z
      .enum(INSTRUMENT_FAMILIES)
      .meta({ description: "How it's played, which decides how it's drawn" }),
    id: instrumentIdSchema,
    name: z.string().meta({ description: "Its name in the learner's language" }),
  })
  .meta({ id: "InstrumentChoice" });

export type InstrumentChoice = z.infer<typeof instrumentChoiceSchema>;
