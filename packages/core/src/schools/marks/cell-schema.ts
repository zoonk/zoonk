import { z } from "zod";
import { CELL_STATES } from "./cell";

/** A cell as a page gets it, and as a closed term keeps it. */
export const cellSchema = z
  .object({
    from: z.object({ outOf: z.number(), points: z.number() }).nullable(),
    isAsked: z.boolean(),
    isTyped: z.boolean(),
    state: z.enum(CELL_STATES),
    value: z.union([z.number(), z.string()]).nullable(),
  })
  .meta({ id: "MarkCell" });
