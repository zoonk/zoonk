import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { shownNameSchema } from "../day/see-class";
import { localizedSchema } from "../places/place-schema";
import { MOST_STOPS } from "./path-shape";
import { FEWEST_QUESTIONS } from "./plan-path";

const MOST_QUESTIONS = 20;

/** An activity as it's given: the very lesson or questions the teacher was shown. */
export const stopToGiveSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("lesson"), lessonId: uuidSchema() }),
    z.strictObject({
      itemIds: z.array(uuidSchema()).min(FEWEST_QUESTIONS).max(MOST_QUESTIONS),
      kind: z.literal("practice"),
      skillId: uuidSchema(),
    }),
  ])
  .meta({ id: "StopToGive" });
export type StopToGive = z.output<typeof stopToGiveSchema>;

export const stopsToGiveSchema = z.array(stopToGiveSchema).min(1).max(MOST_STOPS);

/** `making`: somebody asked for it, and it's here in minutes. `missing`: nobody wrote it. */
const STOP_STATES = ["making", "missing", "ready"] as const;

const foundStopSchema = z
  .object({
    /** The official topic whose lessons would be written. Null for anything else. */
    itemId: z.string().nullable(),
    /** The bank's questions, in the order they'd be asked. Empty for a lesson. */
    itemIds: z.array(z.string()),
    /** The same activity has the same one in every row. */
    key: z.string(),
    kind: z.enum(["lesson", "practice"]),
    lessonId: z.string().nullable(),
    minutes: z.int().nullable(),
    picture: lessonIconSchema,
    skillId: z.string(),
    state: z.enum(STOP_STATES),
    title: z.string(),
  })
  .meta({ id: "FoundStop" });
export type FoundStop = z.output<typeof foundStopSchema>;

export function toStopToGive(stop: FoundStop): StopToGive {
  return stop.kind === "lesson"
    ? { kind: "lesson", lessonId: stop.lessonId ?? "" }
    : { itemIds: stop.itemIds, kind: "practice", skillId: stop.skillId };
}

/** An activity a student was given on their path. */
export const givenStopSchema = z.object({
  assignmentId: z.string(),
  kind: z.enum(["lesson", "practice"]),
  lessonId: z.string().nullable(),
  picture: lessonIconSchema,
  /** What a practice is on. */
  skillId: z.string().nullable(),
  title: z.string(),
});

const goalSchema = z
  .object({ id: z.string(), name: z.string(), picture: lessonIconSchema })
  .meta({ id: "PathGoal" });
export type PathGoal = z.output<typeof goalSchema>;

const rowSchema = z
  .object({
    classSubjectId: z.string(),
    goal: goalSchema,
    /** What else these students don't know yet in this subject, each of which could be the goal. */
    goals: z.array(goalSchema),
    gradeKey: z.string(),
    /** What could be added: on the goal, and on what it's built on. */
    more: z.array(foundStopSchema),
    stops: z.array(foundStopSchema),
    students: z.array(
      z
        .object({ enrollmentId: z.string(), name: shownNameSchema, personId: z.string() })
        .meta({ id: "PathStudent" }),
    ),
  })
  .meta({ id: "PathRow" });
export type PathRow = z.output<typeof rowSchema>;

export const pathsToGiveSchema = z.object({
  classId: z.string(),
  className: z.string(),
  languages: z.array(z.string()),
  /** What's missing is written once the school picks a plan. */
  needsPlan: z.boolean(),
  /** Students who would do the same things in the same subject are one, the most students first. */
  rows: z.array(rowSchema),
  /** The subjects of the rows. */
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
});
export type PathsToGive = z.output<typeof pathsToGiveSchema>;
