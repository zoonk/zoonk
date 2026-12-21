import { z } from "zod";

export const SHORT_WRITING_TEMPLATE = "shortWriting";

export function isSkillMismatch({
  template,
  speakingSkill,
  writingSkill,
}: {
  template: string | null;
  speakingSkill?: boolean;
  writingSkill?: boolean;
}) {
  return (
    (template?.trim() === SHORT_WRITING_TEMPLATE && !writingSkill) ||
    (template?.trim() === "speak" && !speakingSkill)
  );
}

export const practiceGapSchema = z.object({
  action: z.string().trim().min(1),
  limitation: z.string().trim().min(1),
});

const missingToolSchema = practiceGapSchema.extend({ template: z.string().trim().min(1) });

export const practiceFitSchema = missingToolSchema.extend({
  limitation: missingToolSchema.shape.limitation.nullable(),
  rejected: z.array(missingToolSchema),
  submission: z.string(),
});
