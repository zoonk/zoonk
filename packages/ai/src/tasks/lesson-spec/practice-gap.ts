import { z } from "zod";

export const practiceGapSchema = z.object({
  action: z.string().trim().min(1),
  limitation: z.string().trim().min(1),
});

export const missingToolSchema = practiceGapSchema.extend({ template: z.string().trim().min(1) });
