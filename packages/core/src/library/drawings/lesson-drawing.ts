import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../icons/lesson-icon-contract";
import { drawingBookSchema } from "./drawing-contract";

/** Icons by the name a screen gives them. */
export const lessonIconsSchema = z.record(z.string(), lessonIconSchema);

/** A lesson's drawing as an app gets it. */
export const lessonDrawingSchema = drawingBookSchema
  .safeExtend({
    icons: lessonIconsSchema.meta({
      description:
        "Every icon the drawing and its screens name. Null while it isn't drawn: leave its room empty",
    }),
    id: uuidSchema(),
  })
  .meta({
    description:
      "The drawing a lesson teaches on: every picture it can show, and which touch leads where. The screens with `drawn` say when each is shown",
    id: "LessonDrawing",
  });

export type LessonDrawing = z.infer<typeof lessonDrawingSchema>;
