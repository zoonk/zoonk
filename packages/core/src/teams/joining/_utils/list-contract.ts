import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type ListedPerson } from "../list/read-people";

export const UNDO_DAYS = 30;
export const MAX_ROWS = 6000;
export const MAX_COLUMNS = 200;
export const MAX_CELL = 2000;
export const MAX_FILE_NAME = 200;

export const listedSchema: z.ZodType<ListedPerson> = z.object({
  email: z.string().nullable(),
  firstDay: z.string().nullable(),
  language: z.enum(SUPPORTED_LOCALES).nullable(),
  lead: z.string().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  place: z.string().nullable(),
  row: z.int(),
  team: z.string().nullable(),
});

const memberSchema = z.object({
  groupId: uuidSchema(),
  leads: z.boolean(),
  personId: uuidSchema(),
});

export const personFieldsSchema = z.object({
  email: z.string().nullable().optional(),
  firstDay: z.string().nullable().optional(),
  language: z.string().nullable().optional(),
  name: z.string().optional(),
  number: z.string().nullable().optional(),
  place: z.string().nullable().optional(),
});

/** What a list changed and what was there before, which is all undoing it needs. */
export const madeSchema = z.object({
  added: z.array(uuidSchema()),
  changed: z.array(
    z.object({
      before: personFieldsSchema,
      /** Whether they had an account there already, or came in later by an email the list gave them. */
      hadCome: z.boolean(),
      id: uuidSchema(),
    }),
  ),
  ended: z.array(uuidSchema()),
  groups: z.array(uuidSchema()),
  joined: z.array(memberSchema),
  left: z.array(memberSchema),
});

export type Made = z.infer<typeof madeSchema>;

const sideSchema = z.object({ name: z.string(), team: z.string().nullable() });

export const planSchema = z.object({
  added: z.int().nonnegative(),
  appliedAt: z.date().nullable(),
  changed: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  doubts: z.array(z.object({ first: sideSchema, id: z.string(), second: sideSchema })),
  fileName: z.string().nullable(),
  id: uuidSchema(),
  missing: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  people: z.int().nonnegative(),
  same: z.int().nonnegative(),
  teams: z.int().nonnegative(),
  withoutEmail: z.int().nonnegative(),
});
