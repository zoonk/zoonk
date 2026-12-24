import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";

export const weeklyRecapInputSchema = z
  .object({
    goalId: uuidSchema()
      .optional()
      .meta({
        description:
          "Counts only what was studied in this goal, and adds its stages completed that week and what comes next. Without it, everything the learner studied",
      }),
    timeZone: answerTimeZoneSchema,
    weekStart: z.iso
      .date()
      .optional()
      .meta({
        description:
          "Any date of the week to recap; defaults to the last finished week (the current one on Sunday, or the first one before any week is finished)",
      }),
  })
  .strict()
  .meta({ id: "WeeklyRecapQuery" });

export type WeeklyRecapInput = z.infer<typeof weeklyRecapInputSchema>;

/** What Today's week draws of `GET /me/weekly-recap`. */
export const weekSummarySchema = z.object({
  badges: z.array(z.unknown()),
  buddyAte: z.object({ fixes: z.int(), newIdeas: z.int(), reviews: z.int() }),
  challengeWins: z.int(),
  comparison: z.object({ minutes: z.int(), questions: z.int() }),
  stagesCompleted: z.array(z.int()),
  turnaround: z.object({ from: z.number(), name: z.string(), to: z.number() }).nullable(),
  week: z.object({ questions: z.int() }),
});

export type WeekSummary = z.infer<typeof weekSummarySchema>;

export const buddyStatusInputSchema = z
  .object({ timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "BuddyStatusQuery" });

export type BuddyStatusInput = z.infer<typeof buddyStatusInputSchema>;
