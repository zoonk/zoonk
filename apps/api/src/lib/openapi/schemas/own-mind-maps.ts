import { mindMapShareCodeSchema } from "@zoonk/core/mind-maps/own-map-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const mindMapPathParamsSchema = z
  .object({ mindMapId: uuidSchema().meta({ description: "The learner's map: its `id`" }) })
  .meta({ id: "MindMapPathParams" });

const MAX_SLUG_LENGTH = 200;

export const mindMapSlugPathParamsSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(MAX_SLUG_LENGTH)
      .meta({ description: "A public map's slug" }),
  })
  .meta({ id: "MindMapSlugPathParams" });

export const mindMapCodePathParamsSchema = z
  .object({ code: mindMapShareCodeSchema })
  .meta({ id: "MindMapCodePathParams" });

export const sharedMindMapImageQuerySchema = z
  .object({
    download: z
      .enum(["true", "false"])
      .optional()
      .meta({ description: "`true` sends it as a file to save" }),
    size: z
      .enum(["full", "thumbnail"])
      .default("full")
      .meta({ description: "`thumbnail`: the 640-pixel copy for lists and previews" }),
  })
  .meta({ id: "SharedMindMapImageQuery" });
