import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { staffApprovalField } from "./staff-approval";

const MAX_PROVENANCE_LENGTH = 200;

export const lessonRegenerationRequestSchema = z
  .object({
    approval: staffApprovalField,
    model: z
      .string()
      .trim()
      .min(1)
      .max(MAX_PROVENANCE_LENGTH)
      .optional()
      .meta({ description: "Rewrite lessons whose screens this model wrote" }),
    promptVersion: z
      .string()
      .trim()
      .min(1)
      .max(MAX_PROVENANCE_LENGTH)
      .optional()
      .meta({ description: "Rewrite lessons whose screens this prompt version wrote" }),
  })
  .strict()
  .refine((body) => Boolean(body.model ?? body.promptVersion), {
    message: "Send a model, a prompt version or both",
  })
  .meta({ id: "LessonRegenerationRequest" });

export const lessonRegenerationResponseSchema = z
  .object({
    lessonIds: z
      .array(uuidSchema())
      .meta({ description: "Lessons taken out of play, each with a writing run started" }),
  })
  .meta({ id: "LessonRegeneration" });

export const lessonRedraftRequestSchema = z
  .object({ approval: staffApprovalField })
  .strict()
  .meta({ id: "LessonRedraftRequest" });

export const lessonRedraftResponseSchema = z
  .object({ lessonId: uuidSchema().meta({ description: "The lesson whose writing run started" }) })
  .meta({ id: "LessonRedraft" });
