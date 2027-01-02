import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Named by whoever asked and kept with the work. `free` is the one course of somebody alone. */
const payerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company"), organizationId: uuidSchema() }),
  z.object({ kind: z.literal("free"), organizationId: uuidSchema(), trainingId: uuidSchema() }),
]);

export type WritingPayer = z.infer<typeof payerSchema>;

const heldLessonSchema = z.object({ holdId: uuidSchema().nullable(), lessonId: uuidSchema() });

export type HeldLesson = z.infer<typeof heldLessonSchema>;

/** Which is on us, so it has no hold. A free course goes on to be written, and a company's waits for its press. */
const NAMING = { courseId: uuidSchema(), payer: payerSchema, requestId: uuidSchema() };

const COURSE_WORK = { ...NAMING, holdId: uuidSchema().nullable() };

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
  /** What can't wait for the next run of every company's messages. */
  z.object({ job: z.literal("sendMessages"), organizationId: uuidSchema() }),
  z.object({
    assignmentId: uuidSchema(),
    isRedated: z.boolean().optional(),
    isRescheduled: z.boolean().optional(),
    job: z.literal("giveToAll"),
    organizationId: uuidSchema(),
  }),
  z.object({ ...COURSE_WORK, job: z.literal("checkCourse") }),
  z.object({ ...NAMING, job: z.literal("nameCourse") }),
  z.object({
    ...COURSE_WORK,
    /** It goes on with what its bill had no room for. */
    isResumed: z.boolean().optional(),
    job: z.literal("writeLanguage"),
  }),
  /** What a company wrote for its people about a course, in another language. */
  z.object({
    holdId: uuidSchema().nullable(),
    job: z.literal("writeWords"),
    language: z.enum(SUPPORTED_LOCALES),
    organizationId: uuidSchema(),
    requestId: uuidSchema(),
    trainingId: uuidSchema(),
  }),
  z.object({
    again: z.boolean().default(false),
    courseId: uuidSchema().nullable(),
    /** The questions at the end of a course, which teach none of its rules. */
    isTest: z.boolean().default(false),
    job: z.literal("writeLessons"),
    lessons: z.array(heldLessonSchema).min(1),
    requestId: uuidSchema(),
  }),
  /** A law's course, on us: every language its brief says somebody wants, whoever asked. */
  z.object({ job: z.literal("writeLaw"), organizationId: uuidSchema(), trainingId: uuidSchema() }),
  /** To whoever waited for it, in every company that gave it. */
  z.object({
    job: z.literal("giveLaw"),
    organizationId: uuidSchema(),
    requestId: uuidSchema(),
    trainingId: uuidSchema(),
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

  if (job.job === "giveLaw") {
    return `${job.job}:${job.trainingId}`;
  }

  return job.job === "finishWaiting" ||
    job.job === "movePeople" ||
    job.job === "sendMessages" ||
    job.job === "writeLaw"
    ? getTeamsJobKey(job)
    : null;
}

/** Asked again under the same key while it waits, it's the same work. */
export function getTeamsJobKey(job: TeamsJob): string {
  switch (job.job) {
    case "movePeople":
      return `${job.job}:${job.listId}`;
    case "testSituation":
      return `${job.job}:${job.situationId}:${job.hash}`;
    case "finishWaiting":
    case "sendMessages":
      return `${job.job}:${job.organizationId}`;
    case "giveToAll":
      return `${job.job}:${job.assignmentId}${job.isRedated ? ":day" : ""}${job.isRescheduled ? ":law" : ""}`;
    case "writeLaw":
      return `${job.job}:${job.trainingId}`;
    // One still going on never keeps the next ask from starting.
    case "checkCourse":
    case "giveLaw":
    case "nameCourse":
    case "writeLanguage":
    case "writeLessons":
    case "writeWords":
      return `${job.job}:${job.requestId}`;
    default:
      return job satisfies never;
  }
}
