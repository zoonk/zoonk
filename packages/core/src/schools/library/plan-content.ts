import {
  atHomeSchema,
  classQuestionsSchema,
  schoolClassSchema,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { type AnyPgColumn, jsonAt } from "@zoonk/db";
import { z } from "zod";

/** Words that were wrong, and what they are now. */
export const swapSchema = z.object({ from: z.string(), to: z.string() }).meta({ id: "Swap" });
export type Swap = z.output<typeof swapSchema>;

/** A whole class, step by step. */
export const classPlanSchema = schoolClassSchema.meta({ id: "ClassPlan" });

/** `TeachingPlan.content`: everything a teacher gives for the items it answers. */
export const planContentSchema = z.object({
  /** What the family of a student who needs this next can do with them. */
  atHome: atHomeSchema.meta({ id: "AtHome" }).nullable().default(null),
  check: classQuestionsSchema.shape.check.element.meta({ id: "ClassQuestion" }).array(),
  /** The drawing of each thing its figures show, by its look. */
  icons: z.array(z.object({ look: z.string(), url: z.string() })).default([]),
  minutes: z.int().positive(),
  plan: classPlanSchema,
  /** The official documents it was written from. */
  sources: z.array(
    z.object({ publisher: z.string().nullable(), title: z.string(), url: z.string().nullable() }),
  ),
  worksheet: classQuestionsSchema.shape.worksheet.meta({ id: "Worksheet" }),
});
export type PlanContent = z.infer<typeof planContentSchema>;

/** How something written was checked, and what each check said. */
export function toChecksSchema<const Piece extends string>(pieces: readonly Piece[]) {
  return z.object({
    /** Words that were wrong in an earlier version. Only what fixes a mistake has them. */
    corrects: z.array(swapSchema).default([]),
    findings: z.array(
      z.object({
        piece: z.enum(pieces),
        problem: z.string(),
        reviewer: z.enum(["code", "solver", "student", "teacher"]),
        stops: z.boolean(),
        swap: swapSchema.nullable(),
      }),
    ),
    fixes: z.int(),
    models: z.array(z.string()),
    /** A stopped one keeps why, and no teacher ever sees it. */
    status: z.enum(["ready", "stopped"]),
  });
}

/** `TeachingPlan.checks`. */
export const planChecksSchema = toChecksSchema([
  "activity",
  "check",
  "home",
  "plan",
  "worksheet",
]).extend({
  parts: z.array(
    z.object({
      asks: z.string(),
      code: z.string(),
      inClass: z.boolean(),
      lesson: z.int().nullable(),
    }),
  ),
  proofs: z.array(
    z.object({
      asks: z.string(),
      code: z.string(),
      isTaught: z.boolean(),
      lessonId: z.string().nullable(),
      model: z.string(),
    }),
  ),
});

/** Only what its readers let through. */
export const IS_READY = {
  RAW: (row: { checks: AnyPgColumn }) => jsonAt(row.checks, ["status"]).eq("ready"),
};

/** The items one plan answers, as the one text its versions share. */
export function toItemsKey(itemIds: readonly string[]): string {
  return itemIds.toSorted().join(" ");
}
