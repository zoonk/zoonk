import { diariesToPrintSchema } from "@zoonk/core/schools/diary/diaries-to-print";
import { papersToPrintSchema } from "@zoonk/core/schools/marks/papers-to-print";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const messageVoiceRequestSchema = z.strictObject({ deliveryId: uuidSchema() });
export const diariesRequestSchema = diariesToPrintSchema.omit({ schoolId: true });
export const papersRequestSchema = papersToPrintSchema.omit({ schoolId: true });

export const boardQuerySchema = z.object({
  turn: z
    .string()
    .optional()
    .meta({ description: "The turn on screen. Answers 204 while it's still that one" }),
});
