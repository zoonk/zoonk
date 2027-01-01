import { z } from "zod";
import { examPaySchema } from "./exam-pay-contract";
import { citationSchema } from "./written-grading";

/** What a notice says each of its jobs pays someone who starts in it. */
export const lookedUpPaySchema = z.object({
  checkedAt: z.iso.datetime(),
  /** What it was read from: each document by id, with its content hash then. */
  documents: z.record(z.string(), z.string()),
  jobs: z.array(
    z.object({
      /** The option that is the job, in a notice read for several; null for the whole reading's. */
      job: z.string().nullable(),
      /** Null when the notice doesn't say, or its two readers don't both say so. */
      stated: examPaySchema.extend({ citation: citationSchema }).nullable(),
    }),
  ),
});

export type LookedUpPay = z.infer<typeof lookedUpPaySchema>;
