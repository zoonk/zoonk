import { type GoalKind } from "@zoonk/db";
import { z } from "zod";
import { goalCreateInputSchema } from "../goals/goal-contract";

const MAX_TITLE_LENGTH = 120;

export const pathLinkStartInputSchema = goalCreateInputSchema
  .pick({ timeZone: true })
  .extend({
    targetDate: z.iso.date().optional().meta({ description: "The day the exam takes place" }),
    title: z.string().trim().min(1).max(MAX_TITLE_LENGTH).optional(),
  })
  .meta({ id: "PathLinkStartInput" });

export type PathLinkStartInput = z.infer<typeof pathLinkStartInputSchema>;

export type PathLinkOutline = {
  estimatedMinutes: number | null;
  subject: { description: string | null; title: string } | null;
  goalKind: GoalKind;
  language: string;
  lessons: number;
  skillCount: number;
  stages: { lessons: number; topics: { lessons: number; name: string }[] }[];
  targetLanguage: string | null;
  topics: { lessons: number; name: string }[];
};
