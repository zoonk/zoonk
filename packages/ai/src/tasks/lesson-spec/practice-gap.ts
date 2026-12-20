import { z } from "zod";

export const SHORT_WRITING_TEMPLATE = "shortWriting";

export function isWritingMismatch({
  template,
  writingSkill,
}: {
  template: string | null;
  writingSkill?: boolean;
}) {
  return template?.trim() === SHORT_WRITING_TEMPLATE && !writingSkill;
}

export const practiceGapSchema = z.object({
  action: z.string().trim().min(1),
  limitation: z.string().trim().min(1),
});

export const missingToolSchema = practiceGapSchema.extend({ template: z.string().trim().min(1) });
