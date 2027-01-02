import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { drawnPersonSchema } from "./drawn-person";

/** A course by its picture, or a practice by who's in it. */
export const thingSchema = z.object({
  id: uuidSchema(),
  kind: z.enum(["situation", "training"]),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  who: drawnPersonSchema.nullable(),
});
