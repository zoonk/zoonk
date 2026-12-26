import { toIsoDay } from "@zoonk/utils/calendar-day";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { GIVE_LOT } from "../../work/give-lot";

const MAX_WORDS = 300;
export const MAX_GROUPS = 200;
const MAX_MONTHS = 60;
const MAX_DAYS = 365;
const MAX_MONTHS_IN = 12;

const wordsSchema = z.string().trim().min(1).max(MAX_WORDS);

export const THINGS_BY_ID = [
  z.strictObject({ kind: z.literal("training"), trainingId: uuidSchema() }),
  z.strictObject({ kind: z.literal("situation"), situationId: uuidSchema() }),
  z.strictObject({ kind: z.literal("language"), language: z.enum(SUPPORTED_LOCALES) }),
] as const;

export const taskSchema = z.strictObject({ kind: z.literal("task"), words: wordsSchema });
export const meetingSchema = z.strictObject({ kind: z.literal("meeting"), words: wordsSchema });

export const givenThingSchema = z.discriminatedUnion("kind", [
  ...THINGS_BY_ID,
  taskSchema.extend({ checkerId: uuidSchema().optional() }),
  meetingSchema,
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

export const givenBySchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ day: z.iso.date(), kind: z.literal("day") }),
    z.strictObject({ days: z.int().min(0).max(MAX_DAYS), kind: z.literal("daysIn") }),
    z.strictObject({ kind: z.literal("monthsIn"), months: z.int().min(1).max(MAX_MONTHS_IN) }),
  ])
  .nullable();

export const everyMonthsSchema = z.int().min(1).max(MAX_MONTHS).nullable();

export type GivenBy = z.output<typeof givenBySchema>;

/** How it's saved. A day is checked by whoever saves it. */
export function toDueColumns(by: GivenBy | undefined): {
  dueInDays: number | null;
  dueInMonths: number | null;
} {
  return {
    dueInDays: by?.kind === "daysIn" ? by.days : null,
    dueInMonths: by?.kind === "monthsIn" ? by.months : null,
  };
}

/** By when a giving already kept says to do it. */
export function readDueColumns({
  dueInDays,
  dueInMonths,
  dueOn,
}: {
  dueInDays: number | null;
  dueInMonths: number | null;
  dueOn: Date | null;
}): GivenBy {
  if (dueOn) {
    return { day: toIsoDay(dueOn), kind: "day" };
  }

  if (dueInMonths !== null) {
    return { kind: "monthsIn", months: dueInMonths };
  }

  return dueInDays === null ? null : { days: dueInDays, kind: "daysIn" };
}

/** What the history keeps of it: a day, a number of days, or a number of months. */
export function toHistoryBy(by: GivenBy | undefined): number | string | { months: number } | null {
  if (by?.kind === "day") {
    return by.day;
  }

  return by?.kind === "monthsIn" ? { months: by.months } : (by?.days ?? null);
}
