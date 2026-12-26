import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PersonChange, type PlannedPerson } from "../list/find-change";
import { type ListedPerson } from "../list/read-people";

export const UNDO_DAYS = 30;
/** Of all its sheets together. */
export const MAX_ROWS = 6000;
/** A year of days, with room for who each line is about. */
export const MAX_COLUMNS = 400;
/** As much as a cell of Excel holds. */
export const MAX_CELL = 32_767;
export const MAX_FILE_NAME = 200;

/** Whoever is written as leading a team, by name or email. */
const ledSchema = z.object({ lead: z.string(), team: z.string() });

const factsShape = {
  email: z.string().nullable(),
  firstDay: z.string().nullable(),
  language: z.enum(SUPPORTED_LOCALES).nullable(),
  name: z.string(),
  number: z.string().nullable(),
  place: z.string().nullable(),
};

const listedSchema: z.ZodType<ListedPerson> = z.object({
  ...factsShape,
  lead: z.string().nullable(),
  leads: z.array(ledSchema),
  // A list somebody sent before we kept these is still theirs to add.
  mistyped: z.string().nullable().default(null),
  notDay: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  row: z.int(),
  sheet: z.string().nullable().default(null),
  teams: z.array(z.string()),
  unread: z.string().nullable().default(null),
});

/**
 * What we read of a list nobody added yet. `isWhole`: we read all of it, so who isn't on it is known. `seenIds`: people of the company who are somewhere on it, and not as one of its people. `unused`: what of it nobody
 * was read from, by name, and `columns` the names of the columns we didn't use.
 */
export const droppedSchema = z.object({
  columns: z.array(z.string()),
  isWhole: z.boolean(),
  listed: z.array(listedSchema),
  seenIds: z.array(uuidSchema()),
  unused: z.array(z.string()),
});

export type Dropped = z.output<typeof droppedSchema>;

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
  leads: z.array(ledSchema).default([]),
  leave: z.array(uuidSchema()),
});

export type Agreed = z.infer<typeof agreedSchema>;

const memberSchema = z.object({
  groupId: uuidSchema(),
  leads: z.boolean(),
  personId: uuidSchema(),
});

export type Member = z.infer<typeof memberSchema>;

export const madeSchema = z.object({
  added: z.array(uuidSchema()),
  changed: z.array(
    z.object({
      /** What the list wrote, so an undo leaves alone what somebody changed since. */
      after: personFieldsSchema,
      before: personFieldsSchema,
      /** Whether they had an account there already, or came in later by an email the list gave them. */
      hadCome: z.boolean(),
      id: uuidSchema(),
    }),
  ),
  changedCount: z.int().nonnegative(),
  /** Whoever the list took out, with what they were there and the last day they had already. */
  ended: z.array(
    z.object({
      id: uuidSchema(),
      leavesOn: z.iso.date().nullable(),
      role: z.enum(["learns", "writes"]),
    }),
  ),
  groups: z.array(uuidSchema()),
  joined: z.array(memberSchema),
  left: z.array(memberSchema),
  leftCount: z.int().nonnegative(),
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
  firstDay: z.string().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  phone: z.string().nullable(),
  team: z.string().nullable(),
});

const readPersonSchema = z.object({
  email: z.string().nullable(),
  name: z.string(),
  /** More than one for whoever is on two tabs, or twice in a column of teams. */
  teams: z.array(z.string()),
});

export const planSchema = z.object({
  added: z.array(
    readPersonSchema.extend({
      firstDay: z.iso.date().nullable(),
      row: z.int(),
      sheet: z.string().nullable(),
    }),
  ),
  changed: z.array(
    readPersonSchema.extend({
      firstDay: z.iso.date().nullable(),
      id: uuidSchema(),
      number: z.string().nullable(),
      place: z.string().nullable(),
    }),
  ),
  doubts: z.array(
    z.object({
      first: sideSchema,
      id: z.string(),
      /** The line it's asked about, when both are on the list. */
      into: z.int().nullable(),
      isLikely: z.boolean(),
      knownId: uuidSchema().nullable(),
      row: z.int(),
      second: sideSchema,
    }),
  ),
  fileName: z.string().nullable(),
  id: uuidSchema(),
  isFirst: z.boolean(),
  /** Whoever leads one of these teams from now on. */
  leads: z.array(ledSchema.extend({ lines: z.array(z.string()), name: z.string() })),
  missing: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  mistyped: z.array(z.object({ email: z.string(), name: z.string() })),
  newTeams: z.array(z.object({ id: z.string(), lines: z.array(z.string()), name: z.string() })),
  same: z.int().nonnegative(),
  teamDoubts: z.array(
    z.object({ id: z.string(), people: z.array(z.string()), sameAs: z.string(), team: z.string() }),
  ),
  unread: z.object({
    /** By the names over them. */
    columns: z.array(z.string()),
    /** What stood for a first day and isn't one, and whose. */
    days: z.array(z.object({ day: z.string(), name: z.string() })),
    hasColumns: z.boolean(),
    words: z.array(z.string()),
  }),
});
