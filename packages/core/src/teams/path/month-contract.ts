import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { personLookSchema } from "../people/person-look-contract";
import { drawnPersonSchema } from "../pictures/drawn-person";

const whoShownSchema = z.object({
  as: z.enum(["buddy", "lead", "person"]),
  id: uuidSchema(),
  look: personLookSchema,
  name: z.string(),
});

export const monthItemSchema = z.object({
  at: z.string().nullable(),
  day: z.int(),
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  isRequired: z.boolean(),
  kind: z.enum(["do", "learn", "meet", "practice", "say"]),
  /** Whom a practice is with. */
  person: drawnPersonSchema.nullable(),
  picture: lessonIconSchema.nullable(),
  startedOn: z.date().nullable(),
  title: z.string(),
  who: whoShownSchema.nullable(),
  workId: uuidSchema(),
});

export type ShownMonthItem = z.output<typeof monthItemSchema>;
