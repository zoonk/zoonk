import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { drawingFields } from "../content-fixes/handlers/lesson-screens/schema";

const MOST_LISTED = 100;
const LISTED = 20;

export const drawnLessonParamsSchema = z.strictObject({ lessonId: uuidSchema() });

export const drawnLessonsToFixSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(MOST_LISTED).default(LISTED),
});

export const drawnLessonCheckSchema = z.strictObject({ ...drawingFields, lessonId: uuidSchema() });
