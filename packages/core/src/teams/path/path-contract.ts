import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { BEFORE_DAY_ONE, LAST_DAY } from "./path-parts";

const MAX_WORDS = 300;
const MAX_TITLE = 80;
export const MAX_ROWS = 60;

const buddySchema = z.strictObject({ kind: z.literal("buddy") });
const leadSchema = z.strictObject({ kind: z.literal("lead") });

/** Somebody by name, or whoever that is for each new person. */
const whoSchema = z.discriminatedUnion("kind", [
  buddySchema,
  leadSchema,
  z.strictObject({ kind: z.literal("person"), personId: uuidSchema() }),
]);

/** An AI that isn't told who works there can't name anybody. */
const roleSchema = z.discriminatedUnion("kind", [buddySchema, leadSchema]);

export type PathWho = z.output<typeof whoSchema>;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

const whenShape = {
  /** The hour of its day, where the person is. */
  at: z
    .string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)
    .nullable()
    .default(null),
  /** 1 is their first day, 2 the next one they work, and 0 the one before they start. */
  day: z.int().min(BEFORE_DAY_ONE).max(LAST_DAY),
};

const lessonsShape = [
  z.strictObject({ ...whenShape, kind: z.literal("learn"), trainingId: uuidSchema().nullable() }),
  z.strictObject({
    ...whenShape,
    kind: z.literal("practice"),
    situationId: uuidSchema().nullable(),
  }),
] as const;

/** What a row is. A course or a practice nobody picked yet waits, and nobody gets that row. */
export const pathThingSchema = z.discriminatedUnion("kind", [
  ...lessonsShape,
  z.strictObject({ ...whenShape, kind: z.literal("meet"), who: whoSchema, words: wordsSchema }),
  z.strictObject({
    ...whenShape,
    kind: z.literal("do"),
    /** Who says it's done. Null: the person does. */
    who: whoSchema.nullable(),
    words: wordsSchema,
  }),
  /** What only a person can say of somebody, such as whether they're ready for calls. */
  z.strictObject({ ...whenShape, kind: z.literal("say"), who: whoSchema, words: wordsSchema }),
]);

/** The same, as a company's AI asks for it. */
const proposedThingSchema = z.discriminatedUnion("kind", [
  ...lessonsShape,
  z.strictObject({ ...whenShape, kind: z.literal("meet"), who: roleSchema, words: wordsSchema }),
  z
    .strictObject({
      ...whenShape,
      kind: z.literal("do"),
      who: roleSchema.nullable(),
      words: wordsSchema,
    })
    .meta({ description: "who says it's done. null: the new person does" }),
  z
    .strictObject({ ...whenShape, kind: z.literal("say"), who: roleSchema, words: wordsSchema })
    .meta({
      description: "A question only a person answers about them, such as “Ready for calls?”",
    }),
]);

export type PathThing = z.output<typeof pathThingSchema>;

const givenRowSchema = z.object({
  assignmentId: uuidSchema(),
  /** The day one person starts it. Null: each one's own first day. */
  from: z.iso.date().nullable(),
});

const savedRowSchema = z.object({
  /** What gives it to people, one for each time the month was given. */
  given: z.array(givenRowSchema).default([]),
  id: uuidSchema(),
  thing: pathThingSchema,
});

export type SavedRow = z.output<typeof savedRowSchema>;

/** What `TeamsPath.rows` holds. */
export const savedRowsSchema = z.array(savedRowSchema).max(MAX_ROWS);

export const pathTitleSchema = z.string().trim().min(1).max(MAX_TITLE);
export const pathThingsSchema = z.array(pathThingSchema).max(MAX_ROWS);

export const proposedPathSchema = z.strictObject({
  things: z
    .array(proposedThingSchema)
    .min(1)
    .max(MAX_ROWS)
    .meta({
      description:
        "day 1 is each person's first day of work, 2 the next one they work, and 0 the day before they start",
    }),
  title: pathTitleSchema,
});

export function isPicked(thing: PathThing): boolean {
  if (thing.kind === "learn") {
    return thing.trainingId !== null;
  }

  return thing.kind !== "practice" || thing.situationId !== null;
}
