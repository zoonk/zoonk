import {
  atHomeSchema,
  classQuestionsSchema,
  schoolClassSchema,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { z } from "zod";

const swapSchema = z.object({ from: z.string(), to: z.string() });

/** `TeachingPlan.content`: everything a teacher gives for the items it answers. */
export const planContentSchema = z.object({
  /** What the family of a student who needs this next can do with them. */
  atHome: atHomeSchema.nullable().default(null),
  check: classQuestionsSchema.shape.check,
  /** The drawing of each thing its figures show, by its look. */
  icons: z.array(z.object({ look: z.string(), url: z.string() })).default([]),
  minutes: z.int().positive(),
  plan: schoolClassSchema,
  /** The official documents it was written from. */
  sources: z.array(
    z.object({ publisher: z.string().nullable(), title: z.string(), url: z.string().nullable() }),
  ),
  worksheet: classQuestionsSchema.shape.worksheet,
});
export type PlanContent = z.infer<typeof planContentSchema>;

/** `TeachingPlan.checks`: how it was checked, and what each check said. */
export const planChecksSchema = z.object({
  /** Words that were wrong in an earlier version. Only what fixes a mistake has them. */
  corrects: z.array(swapSchema).default([]),
  findings: z.array(
    z.object({
      piece: z.enum(["activity", "check", "home", "plan", "worksheet"]),
      problem: z.string(),
      reviewer: z.enum(["code", "solver", "student", "teacher"]),
      stops: z.boolean(),
      swap: swapSchema.nullable(),
    }),
  ),
  fixes: z.int(),
  models: z.array(z.string()),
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
  /** A stopped one keeps why, and no teacher ever sees it. */
  status: z.enum(["ready", "stopped"]),
});

/** Only what its readers let through. */
export const READY_PLAN = { checks: { equals: "ready", path: ["status"] } } as const;

/** The items one plan answers, as the one text its versions share. */
export function toItemsKey(itemIds: readonly string[]): string {
  return itemIds.toSorted().join(" ");
}
