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
  isNamed: z.boolean(),
  lead: z.string().nullable(),
  leads: z.array(ledSchema),
  // A list somebody sent before we kept these is still theirs to add.
  mistyped: z.string().nullable().default(null),
  notDay: z.string().nullable().default(null),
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
  email: z.string(),
  rows: z.array(z.int()),
  teams: z.array(z.string()),
});

export const personFieldsSchema = z.object({
  email: z.string().optional(),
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
  /** Whoever on it was at the company already. */
  there: z.array(uuidSchema()).default([]),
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
  /** How many of the agreed ones were done, since whoever came in meanwhile isn't among the added. */
  addedCount: z.int().nonnegative(),
  changed: z.array(
    z.object({
      /** What the list wrote, so an undo leaves alone what somebody changed since. */
      after: personFieldsSchema,
      before: personFieldsSchema,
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
  addedCount: 0,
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

const readPersonSchema = z.object({
  name: z.string(),
  /** More than one for whoever is on two tabs, or twice in a column of teams. */
  teams: z.array(z.string()),
});

export const planSchema = z.object({
  added: z.array(
    readPersonSchema.extend({
      email: z.string(),
      firstDay: z.iso.date().nullable(),
      row: z.int(),
      sheet: z.string().nullable(),
    }),
  ),
  changed: z.array(
    readPersonSchema.extend({
      /** Null where it stays as it was, like the others. */
      email: z.string().nullable(),
      firstDay: z.iso.date().nullable(),
      id: uuidSchema(),
      number: z.string().nullable(),
      place: z.string().nullable(),
    }),
  ),
  fileName: z.string().nullable(),
  id: uuidSchema(),
  isFirst: z.boolean(),
  /** Whoever leads one of these teams from now on. */
  leads: z.array(ledSchema.extend({ lines: z.array(z.string()), name: z.string() })),
  missing: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  /** Whoever is typed by the name of somebody who's there, with another email. Left out, they're two people. */
  namesakes: z.array(
    z.object({
      email: z.string(),
      id: z.string(),
      person: z.object({ email: z.string(), id: uuidSchema(), name: z.string() }),
      row: z.int(),
    }),
  ),
  /** Whoever isn't added before somebody types an email of their own (`writeListEmails`). */
  needEmail: z.array(
    z.object({
      isOf: z.string().nullable(),
      name: z.string(),
      row: z.int(),
      sheet: z.string().nullable(),
      written: z.string().nullable(),
    }),
  ),
  newTeams: z.array(z.object({ id: z.string(), lines: z.array(z.string()), name: z.string() })),
  same: z.int().nonnegative(),
  teamDoubts: z.array(
    z.object({ id: z.string(), people: z.array(z.string()), sameAs: z.string(), team: z.string() }),
  ),
  /** Whoever on it is at the company already. */
  there: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  unread: z.object({
    /** By the names over them. */
    columns: z.array(z.string()),
    /** What stood for a first day and isn't one, and whose. */
    days: z.array(z.object({ day: z.string(), name: z.string() })),
    hasColumns: z.boolean(),
    words: z.array(z.string()),
  }),
});
