import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { GIVE_LOT } from "../../work/give-lot";

const MAX_WORDS = 300;
const MAX_GROUPS = 200;
const MAX_MONTHS = 60;
const MAX_DAYS = 365;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

/** What somebody gives: a course, a conversation to practice, a language, something to do or somebody to meet. */
export const givenThingSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("training"), trainingId: uuidSchema() }),
  z.strictObject({ kind: z.literal("situation"), situationId: uuidSchema() }),
  z.strictObject({ kind: z.literal("language"), language: z.enum(SUPPORTED_LOCALES) }),
  z.strictObject({
    checkerId: uuidSchema().optional(),
    kind: z.literal("task"),
    words: wordsSchema,
  }),
  z.strictObject({ kind: z.literal("meeting"), words: wordsSchema }),
]);

export type GivenThing = z.output<typeof givenThingSchema>;

export const givenToSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("everyone") }),
  z.strictObject({
    groupIds: z.array(uuidSchema()).max(MAX_GROUPS).default([]),
    kind: z.literal("some"),
    personIds: z.array(uuidSchema()).max(GIVE_LOT).default([]),
  }),
]);

export type GivenTo = z.output<typeof givenToSchema>;

/** One day for everybody, or so many days after each one starts there. */
export const givenBySchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ day: z.iso.date(), kind: z.literal("day") }),
    z.strictObject({ days: z.int().min(0).max(MAX_DAYS), kind: z.literal("daysIn") }),
  ])
  .nullable();

export const everyMonthsSchema = z.int().min(1).max(MAX_MONTHS).nullable();
