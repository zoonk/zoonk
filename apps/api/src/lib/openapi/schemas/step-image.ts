import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const stepImageObjectSchema = z.object({
  alt: z.string(),
  clip: z
    .object({ durationMs: z.int().positive(), url: z.string() })
    .optional()
    .meta({ description: "The picture moving, without sound. `url` is always the still" }),
  height: z.int().nullable(),
  id: uuidSchema().meta({ description: "The image's media asset, to vote on the image itself" }),
  url: z.string(),
  width: z.int().nullable(),
});

export const stepImageSchema = stepImageObjectSchema
  .nullable()
  .meta({ description: "The screen's image and its text alternative" });
