import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/**
 * Named by whoever asked and kept with the work. `free` is the one course of somebody alone, and `zoonk` what
 * we write ahead for every company.
 */
const payerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company"), organizationId: uuidSchema() }),
  z.object({ kind: z.literal("free"), organizationId: uuidSchema(), trainingId: uuidSchema() }),
  z.object({ kind: z.literal("zoonk") }),
]);

export type WritingPayer = z.infer<typeof payerSchema>;

const heldLessonSchema = z.object({ holdId: uuidSchema().nullable(), lessonId: uuidSchema() });

export type HeldLesson = z.infer<typeof heldLessonSchema>;

/**
 * Work a write of Teams owes, one member for each kind. They share the follow-up kind `teams`, so a new one
 * needs no migration: add it here, its key below and its run in the API's `teams-job-workflow.ts`.
 */
export const teamsJobSchema = z.discriminatedUnion("job", [
  z.object({ job: z.literal("movePeople"), listId: uuidSchema(), organizationId: uuidSchema() }),
  z.object({
    hash: z.string(),
    holdId: uuidSchema(),
    job: z.literal("testSituation"),
    organizationId: uuidSchema(),
    situationId: uuidSchema(),
  }),
  z.object({ job: z.literal("finishWaiting"), organizationId: uuidSchema() }),
  z.object({
    assignmentId: uuidSchema(),
    isRedated: z.boolean().optional(),
    job: z.literal("giveToAll"),
    organizationId: uuidSchema(),
  }),
  z.object({
    courseId: uuidSchema(),
    holdId: uuidSchema().nullable(),
    job: z.literal("writeCourse"),
    payer: payerSchema,
    requestId: uuidSchema(),
  }),
  z.object({
    courseId: uuidSchema(),
    holdId: uuidSchema().nullable(),
    job: z.literal("writeLanguage"),
    payer: payerSchema,
    requestId: uuidSchema(),
  }),
  z.object({
    again: z.boolean().default(false),
    courseId: uuidSchema().nullable(),
    job: z.literal("writeLessons"),
    lessons: z.array(heldLessonSchema).min(1),
    requestId: uuidSchema(),
  }),
]);

export type TeamsJob = z.infer<typeof teamsJobSchema>;

/**
 * Null for a job that runs once however many times it's asked. The others bring something to how it is when
 * they run, and the run that's working may have read it before this ask. So each ask has a run of its own,
 * after the ones before it.
 */
export function getTeamsJobTurn(job: TeamsJob): string | null {
  // Giving something and giving it a new day share their turns.
  if (job.job === "giveToAll") {
    return `${job.job}:${job.assignmentId}`;
  }

  return job.job === "finishWaiting" || job.job === "movePeople" ? getTeamsJobKey(job) : null;
}

export function getCourseWritingKey(courseId: string): string {
  return `writeCourse:${courseId}`;
}

/** Asked again under the same key while it waits, it's the same work. */
export function getTeamsJobKey(job: TeamsJob): string {
  switch (job.job) {
    case "movePeople":
      return `${job.job}:${job.listId}`;
    case "testSituation":
      return `${job.job}:${job.situationId}:${job.hash}`;
    case "finishWaiting":
      return `${job.job}:${job.organizationId}`;
    case "giveToAll":
      return `${job.job}:${job.assignmentId}${job.isRedated ? ":day" : ""}`;
    case "writeCourse":
      return getCourseWritingKey(job.courseId);
    case "writeLanguage":
      return `${job.job}:${job.courseId}`;
    case "writeLessons":
      return `${job.job}:${job.requestId}`;
    default:
      return job satisfies never;
  }
}
