import { type GoalKind } from "@zoonk/db";
import { z } from "zod";
import { goalCreateInputSchema, goalDraftSchema } from "../goals/goal-contract";

const MAX_TITLE_LENGTH = 120;

export const pathLinkStartInputSchema = goalCreateInputSchema
  .pick({ timeZone: true })
  .extend({
    language: goalDraftSchema.shape.language
      .optional()
      .meta({
        description:
          "The language the learner studies in, for a plan to play an instrument, whose lessons come in every language. Any other plan keeps the shared plan's language",
      }),
    targetDate: z.iso.date().optional().meta({ description: "The day the exam takes place" }),
    title: z.string().trim().min(1).max(MAX_TITLE_LENGTH).optional(),
  })
  .meta({ id: "PathLinkStartInput" });

export type PathLinkStartInput = z.infer<typeof pathLinkStartInputSchema>;

export type PathLinkOutline = {
  estimatedMinutes: number;
  subject: { description: string | null; title: string } | null;
  goalKind: GoalKind;
  language: string;
  lessons: number;
  stages: { lessons: number; topics: { lessons: number; name: string }[] }[];
  targetLanguage: string | null;
};
