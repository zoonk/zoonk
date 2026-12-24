import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PersonChange, type PlannedPerson } from "../list/plan-list";
import { type ListedPerson } from "../list/read-people";

export const UNDO_DAYS = 30;
export const MAX_ROWS = 6000;
export const MAX_COLUMNS = 200;
export const MAX_CELL = 2000;
export const MAX_FILE_NAME = 200;

const factsShape = {
  email: z.string().nullable(),
  firstDay: z.string().nullable(),
  language: z.enum(SUPPORTED_LOCALES).nullable(),
  lead: z.string().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  place: z.string().nullable(),
};

/** A list's lines, before somebody adds them. */
export const listedSchema: z.ZodType<ListedPerson> = z.object({
  ...factsShape,
  row: z.int(),
  team: z.string().nullable(),
});

const plannedSchema: z.ZodType<PlannedPerson> = z.object({
  ...factsShape,
  rows: z.array(z.int()),
  teams: z.array(z.string()),
});

export const personFieldsSchema = z.object({
  email: z.string().nullable().optional(),
  firstDay: z.string().nullable().optional(),
  language: z.string().nullable().optional(),
  name: z.string().optional(),
  number: z.string().nullable().optional(),
  place: z.string().nullable().optional(),
});

const changeSchema: z.ZodType<PersonChange> = z.object({
  after: personFieldsSchema,
  id: uuidSchema(),
  name: z.string(),
  teams: z.array(z.string()),
});

/** What somebody said yes to, kept in place of the lines: each lot does the next part of exactly this. */
export const agreedSchema = z.object({
  add: z.array(plannedSchema),
  change: z.array(changeSchema),
  leave: z.array(uuidSchema()),
});

export type Agreed = z.infer<typeof agreedSchema>;

const memberSchema = z.object({
  groupId: uuidSchema(),
  leads: z.boolean(),
  personId: uuidSchema(),
});

export type Member = z.infer<typeof memberSchema>;

/** How far a list got and what was there before, which is all that going on or undoing it needs. */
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
  /** How many of `change` were done, those with nothing to undo among them. */
  changedCount: z.int().nonnegative(),
  ended: z.array(uuidSchema()),
  groups: z.array(uuidSchema()),
  joined: z.array(memberSchema),
  /** The teams people moved out of. */
  left: z.array(memberSchema),
  /** How many of `leave` were taken out. */
  leftCount: z.int().nonnegative(),
  /** Who started to lead a team they were in. */
  promoted: z.array(memberSchema),
  state: z.enum(["adding", "added", "undoing", "undone"]),
});

export type Made = z.infer<typeof madeSchema>;

export const NOTHING_MADE: Made = {
  added: [],
  changed: [],
  changedCount: 0,
  ended: [],
  groups: [],
  joined: [],
  left: [],
  leftCount: 0,
  promoted: [],
  state: "adding",
};

const sideSchema = z.object({
  email: z.string().nullable(),
  name: z.string(),
  team: z.string().nullable(),
});

/** What a list says of somebody. */
const readPersonSchema = z.object({
  email: z.string().nullable(),
  name: z.string(),
  team: z.string().nullable(),
});

export const planSchema = z.object({
  /** Everybody new, each with the first line they're on. */
  added: z.array(readPersonSchema.extend({ row: z.int() })),
  /** Whoever is there already, with only what's new of theirs. */
  changed: z.array(
    readPersonSchema.extend({
      id: uuidSchema(),
      number: z.string().nullable(),
      place: z.string().nullable(),
    }),
  ),
  doubts: z.array(
    z.object({
      first: sideSchema,
      id: z.string(),
      knownId: uuidSchema().nullable(),
      row: z.int(),
      second: sideSchema,
    }),
  ),
  fileName: z.string().nullable(),
  id: uuidSchema(),
  isFirst: z.boolean(),
  missing: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  newTeams: z.array(z.string()),
  same: z.int().nonnegative(),
  teamDoubts: z.array(
    z.object({ id: z.string(), people: z.array(z.string()), sameAs: z.string(), team: z.string() }),
  ),
});
