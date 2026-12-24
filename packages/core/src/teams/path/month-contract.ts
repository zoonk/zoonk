import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const whoShownSchema = z.object({
  as: z.enum(["buddy", "lead", "person"]),
  id: uuidSchema(),
  name: z.string(),
});

/** One row of a first month, for the person themselves and for whoever leads them. */
export const monthItemSchema = z.object({
  /** The hour of its day, where they are. */
  at: z.string().nullable(),
  /** 0 is before their first day. */
  day: z.int(),
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  isRequired: z.boolean(),
  kind: z.enum(["do", "learn", "meet", "practice", "say"]),
  startedOn: z.date().nullable(),
  title: z.string(),
  /** Who they meet, or who says it's done. Null when they do. */
  who: whoShownSchema.nullable(),
  workId: uuidSchema(),
});

export type ShownMonthItem = z.output<typeof monthItemSchema>;
